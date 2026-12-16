// How a stored booking is worded on the admin bookings list.

import type { Booking } from "@/db/schema";

export type BookingState = {
  label: string;
  tone: "ok" | "warn" | "muted";
};

export function bookingState(
  booking: Pick<Booking, "paymentStatus" | "status" | "smoobuReservationId">
): BookingState {
  const hasNumber = booking.smoobuReservationId !== null;
  switch (booking.paymentStatus) {
    case "paid":
      return hasNumber
        ? { label: "Deposit paid", tone: "ok" }
        : { label: "Deposit paid, check Smoobu", tone: "warn" };
    case "authorized":
      return { label: "Deposit not captured", tone: "warn" };
    case "refunded":
      return { label: "Refunded", tone: "muted" };
    case "failed":
      return hasNumber
        ? { label: "Payment failed, check Smoobu", tone: "warn" }
        : { label: "Failed", tone: "muted" };
    case "pending":
      return hasNumber
        ? { label: "Payment not recorded", tone: "warn" }
        : { label: "Not completed", tone: "muted" };
  }
}

/** `amountPaid` is filled in before capture, so it only counts once paid. */
export function depositReceived(
  booking: Pick<Booking, "paymentStatus" | "amountPaid">
): number | null {
  return booking.paymentStatus === "paid" ? booking.amountPaid : null;
}

/**
 * Digits and "+" only. In "+49 (0)151…" the bracketed zero is for domestic
 * dialling and must be dropped once a country code is there.
 */
function dialable(phone: string): string {
  const international = /^\s*(\+|00)/.test(phone);
  const cleaned = international ? phone.replace(/\(0\)/g, "") : phone;
  return cleaned.replace(/[^\d+]/g, "");
}

export function telHref(phone: string): string {
  return `tel:${dialable(phone)}`;
}

/** wa.me needs a country code; a local number like 081… would open a stranger. */
export function whatsappHref(phone: string): string | null {
  const compact = dialable(phone);
  const international = compact.startsWith("+")
    ? compact.slice(1)
    : compact.startsWith("00")
      ? compact.slice(2)
      : null;
  if (!international || !/^[1-9]\d{7,14}$/.test(international)) return null;
  return `https://wa.me/${international}`;
}

// Stay dates are calendar days (YYYY-MM-DD): format in UTC so they never shift.
const STAY_DATE = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const RECEIVED_AT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});

export function formatStayDate(isoDay: string): string {
  const date = new Date(`${isoDay}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? isoDay : STAY_DATE.format(date);
}

/** D1's datetime('now') is UTC but carries no zone marker. */
export function formatReceivedAt(stored: string): string {
  const iso = stored.includes("T") ? stored : `${stored.replace(" ", "T")}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? stored : RECEIVED_AT.format(date);
}
