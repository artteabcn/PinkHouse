import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { ROOM_LABELS } from "@/config/smoobu";
import type { Booking } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import {
  bookingState,
  depositReceived,
  formatReceivedAt,
  formatStayDate,
  telHref,
  whatsappHref,
  type BookingState,
} from "@/lib/booking-display";
import { BOOKING_LIST_LIMIT, listBookings, type BookingView } from "@/lib/db/bookings";
import { cn } from "@/lib/utils";

interface BookingsPageProps {
  searchParams: Promise<{ view?: string | string[] }>;
}

const TABS: { view: BookingView; href: string; label: string }[] = [
  { view: "bookings", href: "/content/bookings", label: "Bookings" },
  { view: "unfinished", href: "/content/bookings?view=unfinished", label: "Unfinished" },
];

const INTRO: Record<BookingView, string> = {
  bookings: "Reservations made on this website, newest first.",
  unfinished:
    "Guests who filled in the form but did not finish paying, or whose booking failed. These are not reservations.",
};

const EMPTY: Record<BookingView, string> = {
  bookings: "No website bookings yet.",
  unfinished: "No unfinished attempts.",
};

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

function BookingCard({ booking }: { booking: Booking }): React.JSX.Element {
  const state = bookingState(booking);
  const deposit = depositReceived(booking);
  const whatsapp = whatsappHref(booking.phone);
  const headingId = `booking-${booking.id}`;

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
              {booking.name}
            </h2>
            <p className="text-brand-teal mt-0.5 text-xs">
              Received {formatReceivedAt(booking.createdAt)} (Koh Samui time)
            </p>
          </div>
          <span className={cn("rounded-full px-3 py-1 text-xs font-medium", TONES[state.tone])}>
            {state.label}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`mailto:${booking.email}`} className={CONTACT_LINK}>
            <Mail className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 py-2 break-all">{booking.email}</span>
          </a>
          <a href={telHref(booking.phone)} className={CONTACT_LINK}>
            <Phone className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 py-2 break-all tabular-nums">{booking.phone}</span>
          </a>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={CONTACT_LINK}>
              <MessageCircle className="size-4 shrink-0" aria-hidden />
              WhatsApp
            </a>
          )}
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Detail term="Room">{ROOM_LABELS[booking.roomId] ?? booking.roomId}</Detail>
          <Detail term="Check-in">{formatStayDate(booking.checkIn)}</Detail>
          <Detail term="Check-out">{formatStayDate(booking.checkOut)}</Detail>
          <Detail term="Guests">{booking.guests}</Detail>
          <Detail term="Total stay">
            {booking.totalPrice === null ? "—" : thb(booking.totalPrice)}
          </Detail>
          <Detail term="Deposit received">{deposit === null ? "—" : thb(deposit)}</Detail>
          {booking.smoobuReservationId !== null && (
            <Detail term="Smoobu number">{booking.smoobuReservationId}</Detail>
          )}
          <Detail term="Guest language">{booking.locale.toUpperCase()}</Detail>
        </dl>

        {booking.notes && (
          <p className="bg-brand-cream text-brand-teal-deep mt-4 rounded-xl px-4 py-3 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
            {booking.notes}
          </p>
        )}
      </article>
    </li>
  );
}

export default async function BookingsPage({
  searchParams,
}: BookingsPageProps): Promise<React.JSX.Element> {
  // Guest details: check here too, not only in the layout, which renders in parallel.
  await requireAdmin();
  const view: BookingView = (await searchParams).view === "unfinished" ? "unfinished" : "bookings";
  const list = await listBookings(view);

  return (
    <div>
      <h1 className="text-brand-teal-deep font-serif text-3xl font-semibold">Bookings</h1>
      <p className="text-brand-teal mt-2 text-sm">{INTRO[view]}</p>

      <nav aria-label="Booking lists" className="mt-6 flex gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.view}
            href={tab.href}
            aria-current={tab.view === view ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-medium transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100",
              tab.view === view
                ? "border-brand-teal-dark bg-brand-teal-dark text-white"
                : "border-brand-teal-light text-brand-teal-dark bg-white"
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {list === null ? (
        <p role="alert" className="mt-6 rounded-2xl bg-amber-100 p-5 text-sm text-amber-900">
          The booking database is not reachable, so bookings cannot be shown.
        </p>
      ) : list.rows.length === 0 ? (
        <p className="text-brand-teal mt-6 rounded-2xl border border-black/5 bg-white p-6 text-sm">
          {EMPTY[view]}
        </p>
      ) : (
        <>
          <p className="text-brand-teal mt-4 text-xs tabular-nums">
            {list.total > BOOKING_LIST_LIMIT
              ? `Showing the newest ${BOOKING_LIST_LIMIT} of ${list.total}.`
              : `${list.total} in this list.`}
          </p>
          <ul className="mt-3 space-y-4">
            {list.rows.map((booking) => (
              <BookingCard key={booking.id} booking={booking} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
