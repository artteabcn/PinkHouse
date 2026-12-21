import { describe, expect, it } from "vitest";
import type { Booking } from "@/db/schema";
import { guestDataWithheld, mergeBookings, ownReservations, periodRange } from "./admin-bookings";
import type { SmoobuReservation } from "./smoobu";

const COSY = 3040751;

function reservation(over: Partial<SmoobuReservation> = {}): SmoobuReservation {
  return {
    id: 1,
    type: "reservation",
    arrival: "2027-01-05",
    departure: "2027-01-09",
    apartment: { id: COSY, name: "Cosy 1" },
    channel: { id: 465000, name: "Airbnb" },
    "guest-name": "Bella Guest",
    email: "bella@example.com",
    phone: "+33 6 00 00 00 00",
    adults: 2,
    children: 1,
    price: 5200,
    ...over,
  };
}

function row(over: Partial<Booking> = {}): Booking {
  return {
    id: 10,
    name: "Alice Martin",
    email: "alice@example.com",
    phone: "+33 6 12 34 56 78",
    roomId: "cosy",
    checkIn: "2027-01-05",
    checkOut: "2027-01-09",
    guests: 2,
    notes: "Late arrival",
    status: "confirmed",
    smoobuApartmentId: COSY,
    smoobuReservationId: 1,
    channelId: 5722806,
    totalPrice: 5200,
    currency: "THB",
    paymentStatus: "paid",
    stripePaymentIntentId: "pi_1",
    amountPaid: 2600,
    locale: "fr",
    createdAt: "2026-12-10 03:00:00",
    updatedAt: "2026-12-10 03:00:00",
    ...over,
  };
}

const range = { departureFrom: "2027-01-01" };
const base = { period: "upcoming", range, complete: true } as const;

describe("periodRange", () => {
  it("uses the Koh Samui calendar day", () => {
    const lateEveningUtc = new Date("2026-12-31T20:00:00Z"); // already 1 January there
    expect(periodRange("upcoming", lateEveningUtc)).toEqual({ departureFrom: "2027-01-01" });
    expect(periodRange("past", lateEveningUtc)).toEqual({
      departureFrom: "2026-01-01",
      departureTo: "2026-12-31",
    });
  });
});

describe("ownReservations", () => {
  it("drops other properties and blocked dates", () => {
    const kept = ownReservations([
      reservation({ id: 1 }),
      reservation({ id: 2, apartment: { id: 3045336, name: "QUESADA" } }),
      reservation({ id: 3, "is-blocked-booking": true }),
      reservation({ id: 4, apartment: undefined }),
    ]);
    expect(kept.map((r) => r.id)).toEqual([1]);
  });
});

describe("guestDataWithheld", () => {
  it("is true only when every reservation is stripped", () => {
    const stripped = reservation({ "guest-name": "", email: "", phone: "" });
    expect(guestDataWithheld([stripped])).toBe(true);
    expect(guestDataWithheld([stripped, reservation()])).toBe(false);
    expect(guestDataWithheld([])).toBe(false);
  });
});

describe("mergeBookings", () => {
  it("joins a website booking to its Smoobu reservation, once", () => {
    const [entry, ...rest] = mergeBookings({
      ...base,
      reservations: [reservation({ "guest-name": "", email: "", phone: "" })],
      website: [row()],
    });
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({
      name: "Alice Martin",
      email: "alice@example.com",
      phone: "+33 6 12 34 56 78",
      room: "Cosy 1",
      guests: 3,
      deposit: 2600,
      notes: "Late arrival",
      direct: true,
      state: { label: "Deposit paid", tone: "ok" },
    });
  });

  it("marks channel bookings as not direct and keeps their own contacts", () => {
    const [entry] = mergeBookings({
      ...base,
      reservations: [reservation({ "price-paid": "Yes" })],
      website: [],
    });
    expect(entry).toMatchObject({
      email: "bella@example.com",
      channel: "Airbnb",
      direct: false,
      deposit: null,
      state: { label: "Paid", tone: "ok" },
    });
  });

  it("counts bookings typed into Smoobu as direct", () => {
    const [entry] = mergeBookings({
      ...base,
      reservations: [reservation({ channel: { id: 9, name: "Direct booking" } })],
      website: [],
    });
    expect(entry.direct).toBe(true);
  });

  it("shows a cancellation as cancelled, whatever was paid", () => {
    const [entry] = mergeBookings({
      ...base,
      reservations: [reservation({ type: "cancellation" })],
      website: [row()],
    });
    expect(entry.state).toEqual({ label: "Cancelled", tone: "muted" });
  });

  it("flags a website booking that Smoobu did not return", () => {
    const [entry] = mergeBookings({ ...base, reservations: [], website: [row()] });
    expect(entry.state).toEqual({ label: "Check in Smoobu", tone: "warn" });
  });

  it("does not flag it when Smoobu was down or cut off", () => {
    for (const over of [{ reservations: null }, { reservations: [], complete: false }]) {
      const [entry] = mergeBookings({ ...base, website: [row()], ...over });
      expect(entry.state?.label).toBe("Deposit paid");
    }
  });

  it("leaves out website bookings outside the dates", () => {
    const old = row({ checkIn: "2026-06-01", checkOut: "2026-06-04" });
    expect(mergeBookings({ ...base, reservations: [], website: [old] })).toEqual([]);
  });

  it("orders upcoming soonest first and past latest first", () => {
    const reservations = [
      reservation({ id: 1, arrival: "2027-03-01" }),
      reservation({ id: 2, arrival: "2027-02-01" }),
    ];
    const upcoming = mergeBookings({ ...base, reservations, website: [] });
    const past = mergeBookings({ ...base, period: "past", reservations, website: [] });
    expect(upcoming.map((e) => e.smoobuNumber)).toEqual([2, 1]);
    expect(past.map((e) => e.smoobuNumber)).toEqual([1, 2]);
  });
});
