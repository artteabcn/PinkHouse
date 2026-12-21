// Builds the admin bookings list: Smoobu knows every reservation, the website
// database knows more about the ones made here (deposit, contact details).

import {
  APARTMENT_TO_ROOM_ID,
  ROOM_LABELS,
  SMOOBU_APARTMENT_IDS,
  SMOOBU_CHANNEL_ID_DIRECT_WEBSITE,
} from "@/config/smoobu";
import type { Booking } from "@/db/schema";
import {
  bookingState,
  depositReceived,
  formatReceivedAt,
  formatStayDate,
  type BookingState,
} from "@/lib/booking-display";
import type { SmoobuReservation } from "@/lib/smoobu";

export type BookingSource = "all" | "direct";
export type BookingPeriod = "upcoming" | "past";

export type BookingEntry = {
  key: string;
  name: string;
  email: string | null;
  phone: string | null;
  room: string;
  checkIn: string;
  checkOut: string;
  guests: number | null;
  total: number | null;
  deposit: number | null;
  notes: string | null;
  language: string | null;
  smoobuNumber: number | null;
  channel: string;
  direct: boolean;
  booked: string | null;
  state: BookingState | null;
};

export type DayRange = { departureFrom: string; departureTo?: string };

const SMOOBU_DIRECT_CHANNEL_TYPE = 13; // "Direct booking" in Smoobu's channel list

// en-CA writes dates as YYYY-MM-DD.
const KOH_SAMUI_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });
const DAY_MS = 86_400_000;

/** Upcoming includes stays in progress; past reaches back twelve months. */
export function periodRange(period: BookingPeriod, now: Date = new Date()): DayRange {
  const today = KOH_SAMUI_DAY.format(now);
  if (period === "upcoming") return { departureFrom: today };
  return {
    departureFrom: KOH_SAMUI_DAY.format(new Date(now.getTime() - 365 * DAY_MS)),
    departureTo: KOH_SAMUI_DAY.format(new Date(now.getTime() - DAY_MS)),
  };
}

function inRange(day: string, range: DayRange): boolean {
  return day >= range.departureFrom && (!range.departureTo || day <= range.departureTo);
}

function text(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

function isCancelled(reservation: SmoobuReservation): boolean {
  return reservation.type === "cancellation";
}

/** Reservations of this property only; the account holds others too. */
export function ownReservations(reservations: SmoobuReservation[]): SmoobuReservation[] {
  const ours = new Set<number>(SMOOBU_APARTMENT_IDS);
  return reservations.filter(
    (r) => !r["is-blocked-booking"] && r.apartment !== undefined && ours.has(r.apartment.id)
  );
}

/** True when Smoobu strips every guest detail, which means the key lacks access. */
export function guestDataWithheld(reservations: SmoobuReservation[]): boolean {
  return (
    reservations.length > 0 &&
    reservations.every((r) => !text(r["guest-name"]) && !text(r.email) && !text(r.phone))
  );
}

function isDirect(reservation: SmoobuReservation, website: Booking | undefined): boolean {
  const channel = reservation.channel;
  return (
    website !== undefined ||
    channel?.id === SMOOBU_CHANNEL_ID_DIRECT_WEBSITE ||
    channel?.channel_id === SMOOBU_DIRECT_CHANNEL_TYPE ||
    /direct/i.test(channel?.name ?? "")
  );
}

function fromReservation(
  reservation: SmoobuReservation,
  website: Booking | undefined
): BookingEntry {
  const roomId = APARTMENT_TO_ROOM_ID[reservation.apartment?.id ?? 0];
  const price = Number(reservation.price);
  const paid = String(reservation["price-paid"]).toLowerCase();
  const adults = reservation.adults ?? null;
  const created = reservation["created-at"]?.slice(0, 10);

  let state: BookingState | null = null;
  if (isCancelled(reservation)) state = { label: "Cancelled", tone: "muted" };
  else if (website) state = bookingState(website);
  else if (paid === "yes" || paid === "true") state = { label: "Paid", tone: "ok" };

  return {
    key: `smoobu-${reservation.id}`,
    name: text(reservation["guest-name"]) ?? website?.name ?? "Guest name not shared",
    email: text(reservation.email) ?? website?.email ?? null,
    phone: text(reservation.phone) ?? website?.phone ?? null,
    room: text(reservation.apartment?.name) ?? ROOM_LABELS[roomId] ?? "Unknown room",
    checkIn: reservation.arrival,
    checkOut: reservation.departure,
    guests: adults === null ? (website?.guests ?? null) : adults + (reservation.children ?? 0),
    total: price > 0 ? price : (website?.totalPrice ?? null),
    deposit: website ? depositReceived(website) : null,
    notes: text(reservation.notice) ?? text(website?.notes),
    language: text(reservation.language) ?? website?.locale ?? null,
    smoobuNumber: reservation.id,
    channel: text(reservation.channel?.name) ?? (website ? "Website" : "Unknown channel"),
    direct: isDirect(reservation, website),
    booked: website
      ? `${formatReceivedAt(website.createdAt)} (Koh Samui time)`
      : created
        ? formatStayDate(created)
        : null,
    state,
  };
}

function fromWebsite(website: Booking, missingFromSmoobu: boolean): BookingEntry {
  return {
    key: `website-${website.id}`,
    name: website.name,
    email: website.email,
    phone: website.phone,
    room: ROOM_LABELS[website.roomId] ?? website.roomId,
    checkIn: website.checkIn,
    checkOut: website.checkOut,
    guests: website.guests,
    total: website.totalPrice,
    deposit: depositReceived(website),
    notes: text(website.notes),
    language: website.locale,
    smoobuNumber: website.smoobuReservationId,
    channel: "Website",
    direct: true,
    booked: `${formatReceivedAt(website.createdAt)} (Koh Samui time)`,
    // It has a Smoobu number but Smoobu did not return it: someone should look.
    state:
      missingFromSmoobu && website.smoobuReservationId !== null
        ? { label: "Check in Smoobu", tone: "warn" }
        : bookingState(website),
  };
}

/**
 * One entry per reservation. `reservations` is null when Smoobu could not be
 * read; `complete` is false when its list was cut off.
 */
export function mergeBookings(input: {
  reservations: SmoobuReservation[] | null;
  website: Booking[];
  period: BookingPeriod;
  range: DayRange;
  complete: boolean;
}): BookingEntry[] {
  const { reservations, website, period, range, complete } = input;
  const byNumber = new Map<number, Booking>();
  for (const row of website) {
    if (row.smoobuReservationId !== null) byNumber.set(row.smoobuReservationId, row);
  }

  const listed = new Set<number>();
  const entries = (reservations ?? []).map((reservation) => {
    listed.add(reservation.id);
    return fromReservation(reservation, byNumber.get(reservation.id));
  });

  for (const row of website) {
    if (row.smoobuReservationId !== null && listed.has(row.smoobuReservationId)) continue;
    if (!inRange(row.checkOut, range)) continue;
    entries.push(fromWebsite(row, reservations !== null && complete));
  }

  const direction = period === "upcoming" ? 1 : -1;
  return entries.sort((a, b) => direction * a.checkIn.localeCompare(b.checkIn));
}
