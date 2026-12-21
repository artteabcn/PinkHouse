import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { ROOM_LABELS } from "@/config/smoobu";
import type { Booking } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import {
  guestDataWithheld,
  mergeBookings,
  ownReservations,
  periodRange,
  type BookingEntry,
  type BookingPeriod,
  type BookingSource,
} from "@/lib/admin-bookings";
import {
  bookingState,
  formatReceivedAt,
  formatStayDate,
  telHref,
  whatsappHref,
  type BookingState,
} from "@/lib/booking-display";
import { BOOKING_LIST_LIMIT, listBookings } from "@/lib/db/bookings";
import { listReservations, SmoobuError } from "@/lib/smoobu";
import { cn } from "@/lib/utils";

interface BookingsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface Choice {
  href: string;
  label: string;
  active: boolean;
}

// Matching needs every website booking, not just a page of them.
const WEBSITE_ROWS = 2000;

const TONES: Record<BookingState["tone"], string> = {
  ok: "bg-brand-teal-light text-brand-teal-deep",
  warn: "bg-amber-100 text-amber-900",
  muted: "bg-black/5 text-brand-teal-dark",
};

const CONTACT_LINK =
  "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-brand-teal-light bg-white px-4 text-sm text-brand-teal-dark transition-[transform,background-color] duration-150 ease-out hover:bg-brand-teal-light/40 active:scale-[0.97] motion-reduce:active:scale-100";

function thb(amount: number): string {
  return `${amount.toLocaleString("en-GB")} THB`;
}

function bookingsHref(source: BookingSource, period: BookingPeriod): string {
  const params = new URLSearchParams();
  if (source === "direct") params.set("source", "direct");
  if (period === "past") params.set("when", "past");
  const query = params.toString();
  return query ? `/content/bookings?${query}` : "/content/bookings";
}

function Choices({ label, choices }: { label: string; choices: Choice[] }): React.JSX.Element {
  return (
    <nav
      aria-label={label}
      className="border-brand-teal-light inline-flex rounded-full border bg-white p-1"
    >
      {choices.map((choice) => (
        <Link
          key={choice.label}
          href={choice.href}
          aria-current={choice.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100",
            choice.active ? "bg-brand-teal-dark text-white" : "text-brand-teal-dark"
          )}
        >
          {choice.label}
        </Link>
      ))}
    </nav>
  );
}

function Detail({
  term,
  children,
}: {
  term: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div>
      <dt className="text-brand-teal text-xs">{term}</dt>
      <dd className="text-brand-teal-deep mt-0.5 text-sm tabular-nums">{children}</dd>
    </div>
  );
}

function BookingCard({ entry }: { entry: BookingEntry }): React.JSX.Element {
  const whatsapp = entry.phone ? whatsappHref(entry.phone) : null;
  const headingId = `booking-${entry.key}`;

  return (
    <li>
      <article
        aria-labelledby={headingId}
        className="rounded-2xl border border-black/5 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-brand-teal-deep font-serif text-2xl font-semibold wrap-anywhere"
            >
              {entry.name}
            </h2>
            {entry.booked && (
              <p className="text-brand-teal mt-0.5 text-xs">Booked {entry.booked}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="border-brand-teal-light text-brand-teal-dark rounded-full border px-3 py-1 text-xs font-medium">
              {entry.channel}
            </span>
            {entry.state && (
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  TONES[entry.state.tone]
                )}
              >
                {entry.state.label}
              </span>
            )}
          </div>
        </div>

        {(entry.email || entry.phone) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {entry.email && (
              <a href={`mailto:${entry.email}`} className={CONTACT_LINK}>
                <Mail className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 py-2 break-all">{entry.email}</span>
              </a>
            )}
            {entry.phone && (
              <a href={telHref(entry.phone)} className={CONTACT_LINK}>
                <Phone className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 py-2 break-all tabular-nums">{entry.phone}</span>
              </a>
            )}
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={CONTACT_LINK}>
                <MessageCircle className="size-4 shrink-0" aria-hidden />
                WhatsApp
              </a>
            )}
          </div>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Detail term="Room">{entry.room}</Detail>
          <Detail term="Check-in">{formatStayDate(entry.checkIn)}</Detail>
          <Detail term="Check-out">{formatStayDate(entry.checkOut)}</Detail>
          <Detail term="Guests">{entry.guests ?? "—"}</Detail>
          <Detail term="Total stay">{entry.total === null ? "—" : thb(entry.total)}</Detail>
          <Detail term="Deposit received">
            {entry.deposit === null ? "—" : thb(entry.deposit)}
          </Detail>
          {entry.smoobuNumber !== null && (
            <Detail term="Smoobu number">{entry.smoobuNumber}</Detail>
          )}
          {entry.language && <Detail term="Guest language">{entry.language.toUpperCase()}</Detail>}
        </dl>

        {entry.notes && (
          <p className="bg-brand-cream text-brand-teal-deep mt-4 rounded-xl px-4 py-3 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
            {entry.notes}
          </p>
        )}
      </article>
    </li>
  );
}

/** A payment attempt that never became a reservation. */
function attemptEntry(row: Booking): BookingEntry {
  return {
    key: `website-${row.id}`,
    name: row.name,
    email: row.email,
    phone: row.phone,
    room: ROOM_LABELS[row.roomId] ?? row.roomId,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    guests: row.guests,
    total: row.totalPrice,
    deposit: null,
    notes: row.notes,
    language: row.locale,
    smoobuNumber: null,
    channel: "Website",
    direct: true,
    booked: null,
    state: bookingState(row),
  };
}

function Notice({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p role="alert" className="mt-4 rounded-2xl bg-amber-100 p-5 text-sm leading-6 text-amber-900">
      {children}
    </p>
  );
}

function EntryList({ entries }: { entries: BookingEntry[] }): React.JSX.Element {
  return (
    <ul className="mt-3 space-y-4">
      {entries.map((entry) => (
        <BookingCard key={entry.key} entry={entry} />
      ))}
    </ul>
  );
}

function Empty({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="text-brand-teal mt-4 rounded-2xl border border-black/5 bg-white p-6 text-sm">
      {children}
    </p>
  );
}

async function Unfinished(): Promise<React.JSX.Element> {
  const list = await listBookings("unfinished");
  if (list === null) {
    return <Notice>The booking database is not reachable, so attempts cannot be shown.</Notice>;
  }
  const entries = list.rows.map((row) => ({
    ...attemptEntry(row),
    booked: `${formatReceivedAt(row.createdAt)} (Koh Samui time)`,
  }));
  if (entries.length === 0) return <Empty>No unfinished attempts.</Empty>;
  return (
    <>
      <p className="text-brand-teal mt-4 text-xs tabular-nums">
        {list.total > BOOKING_LIST_LIMIT
          ? `Showing the newest ${BOOKING_LIST_LIMIT} of ${list.total}.`
          : `${list.total} in this list.`}
      </p>
      <EntryList entries={entries} />
    </>
  );
}

async function readSmoobu(
  range: ReturnType<typeof periodRange>
): Promise<Awaited<ReturnType<typeof listReservations>> | null> {
  try {
    return await listReservations(range);
  } catch (err) {
    // Status only: response bodies can carry guest data.
    console.error(
      "Smoobu reservation list failed:",
      err instanceof SmoobuError ? err.status : err instanceof Error ? err.message : "unknown"
    );
    return null;
  }
}

async function Reservations({
  source,
  period,
}: {
  source: BookingSource;
  period: BookingPeriod;
}): Promise<React.JSX.Element> {
  const range = periodRange(period);
  const [smoobu, website] = await Promise.all([
    readSmoobu(range),
    listBookings("bookings", WEBSITE_ROWS),
  ]);
  const reservations = smoobu ? ownReservations(smoobu.reservations) : null;
  const all = mergeBookings({
    reservations,
    website: website?.rows ?? [],
    period,
    range,
    complete: !smoobu?.truncated,
  });
  const entries = source === "direct" ? all.filter((entry) => entry.direct) : all;

  return (
    <>
      {smoobu === null && (
        <Notice>
          Smoobu could not be reached, so only bookings made on this website are shown. Reload to
          try again.
        </Notice>
      )}
      {reservations && guestDataWithheld(reservations) && (
        <Notice>
          Smoobu is not sending guest names or contacts to the website. In Smoobu, open Settings →
          Advanced → API Keys and tick Guest Data (PII) on the key the website uses.
        </Notice>
      )}
      {website === null && (
        <Notice>
          The website database is not reachable, so deposits received here are not shown.
        </Notice>
      )}
      {smoobu?.truncated && (
        <Notice>Smoobu holds more bookings than can be shown here; this list is cut off.</Notice>
      )}
      {entries.length === 0 ? (
        <Empty>
          {period === "upcoming" ? "No upcoming " : "No past "}
          {source === "direct" ? "direct bookings." : "bookings."}
        </Empty>
      ) : (
        <>
          <p className="text-brand-teal mt-4 text-xs tabular-nums">
            {entries.length} in this list.
          </p>
          <EntryList entries={entries} />
        </>
      )}
    </>
  );
}

export default async function BookingsPage({
  searchParams,
}: BookingsPageProps): Promise<React.JSX.Element> {
  // Guest details: check here too, not only in the layout, which renders in parallel.
  await requireAdmin();
  const params = await searchParams;
  const unfinished = params.view === "unfinished";
  const source: BookingSource = params.source === "direct" ? "direct" : "all";
  const period: BookingPeriod = params.when === "past" ? "past" : "upcoming";

  const intro = unfinished
    ? "Guests who filled in the form but did not finish paying, or whose booking failed. These are not reservations."
    : period === "upcoming"
      ? "Stays ahead or in progress, soonest arrival first."
      : "Stays that ended in the last 12 months, latest first.";

  return (
    <div>
      <h1 className="text-brand-teal-deep font-serif text-3xl font-semibold">Bookings</h1>
      <p className="text-brand-teal mt-2 text-sm">{intro}</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Choices
          label="Booking lists"
          choices={[
            { href: "/content/bookings", label: "Bookings", active: !unfinished },
            {
              href: "/content/bookings?view=unfinished",
              label: "Unfinished",
              active: unfinished,
            },
          ]}
        />
        {!unfinished && (
          <>
            <Choices
              label="Booking source"
              choices={[
                {
                  href: bookingsHref("all", period),
                  label: "All",
                  active: source === "all",
                },
                {
                  href: bookingsHref("direct", period),
                  label: "Direct only",
                  active: source === "direct",
                },
              ]}
            />
            <Choices
              label="Stay dates"
              choices={[
                {
                  href: bookingsHref(source, "upcoming"),
                  label: "Upcoming",
                  active: period === "upcoming",
                },
                {
                  href: bookingsHref(source, "past"),
                  label: "Past",
                  active: period === "past",
                },
              ]}
            />
          </>
        )}
      </div>

      {unfinished ? <Unfinished /> : <Reservations source={source} period={period} />}
    </div>
  );
}
