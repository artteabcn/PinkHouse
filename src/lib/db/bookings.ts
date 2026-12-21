// Read queries for the admin bookings list (/content/bookings). Rows hold guest
// contact details, so only call these after requireAdmin().

import { and, count, desc, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { bookings, type Booking } from "@/db/schema";
import { getDbOrNull } from "@/lib/db/get-db";

export type BookingView = "bookings" | "unfinished";

export const BOOKING_LIST_LIMIT = 200;

export type BookingList = {
  rows: Booking[];
  total: number;
};

// A row is a booking once Smoobu gave it a number, or money moved for it (the
// Stripe webhook can mark a row paid even if the number never got written).
// Everything else is a guest who stopped at, or failed at, the payment step.
function viewFilter(view: BookingView): SQL | undefined {
  const moneyMoved = ["authorized", "paid", "refunded"] as const;
  if (view === "bookings") {
    return or(
      isNotNull(bookings.smoobuReservationId),
      inArray(bookings.paymentStatus, [...moneyMoved])
    );
  }
  return and(
    isNull(bookings.smoobuReservationId),
    inArray(bookings.paymentStatus, ["pending", "failed"])
  );
}

/** Newest first. Returns null when the database is not reachable. */
export async function listBookings(
  view: BookingView,
  limit: number = BOOKING_LIST_LIMIT
): Promise<BookingList | null> {
  const db = await getDbOrNull();
  if (!db) return null;
  const where = viewFilter(view);
  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(where)
      .orderBy(desc(bookings.createdAt), desc(bookings.id))
      .limit(limit),
    db.select({ total: count() }).from(bookings).where(where),
  ]);
  return { rows, total: totals[0]?.total ?? rows.length };
}
