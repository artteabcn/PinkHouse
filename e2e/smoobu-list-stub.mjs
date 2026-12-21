// Stand-in for Smoobu's reservation list. Invented guests, dated relative to the
// run so "upcoming" and "past" stay true. A request header picks the behaviour.
import { AsyncLocalStorage } from "node:async_hooks";

export const smoobuMode = new AsyncLocalStorage();

const PAGE_SIZE = 3; // small on purpose, so the app has to follow the pages

function day(offset) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

const WEBSITE = { id: 5722806, name: "Website" };
const AIRBNB = { id: 465001, name: "Airbnb" };
const BOOKING = { id: 465002, name: "Booking.com" };
const COSY = { id: 3040751, name: "Cosy 1" };

function entry(id, guest, from, to, extra) {
  const slug = guest.split(" ")[0].toLowerCase();
  return {
    id,
    type: "reservation",
    arrival: day(from),
    departure: day(to),
    "created-at": "2026-12-01 10:00",
    apartment: COSY,
    "guest-name": guest,
    email: `${slug}@example.com`,
    phone: "+33 6 00 00 00 00",
    adults: 2,
    children: 0,
    price: 5200,
    "price-paid": "No",
    ...extra,
  };
}

function reservations() {
  return [
    entry(900001, "Alice Martin", 20, 24, { channel: WEBSITE, phone: "+33 6 12 34 56 78" }),
    entry(900002, "Somchai Jaidee", 30, 33, { channel: WEBSITE, phone: "081 234 5678" }),
    entry(910001, "Bella Airbnb", 35, 38, { channel: AIRBNB, "price-paid": "Yes", price: 7000 }),
    entry(910002, "Carl Cancelled", 40, 42, { channel: BOOKING, type: "cancellation" }),
    entry(910003, "Blocked Dates", 45, 47, { channel: BOOKING, "is-blocked-booking": true }),
    entry(910004, "Quentin Elsewhere", 46, 48, {
      channel: BOOKING,
      apartment: { id: 3045336, name: "QUESADA" },
    }),
    entry(910005, "Dora Direct", 70, 74, { channel: { id: 5, name: "Direct booking" } }),
    entry(900003, "Rita Refund", -12, -10, { channel: WEBSITE }),
    entry(910006, "Paul Past", -42, -40, { channel: BOOKING }),
  ];
}

// Every night of the asked range is free, for the booking search.
function rates(url) {
  const from = Date.parse(url.searchParams.get("start_date"));
  const to = Date.parse(url.searchParams.get("end_date"));
  const data = {};
  for (const id of url.searchParams.getAll("apartments[]")) {
    data[id] = {};
    for (let at = from; at <= to; at += 86_400_000) {
      const night = new Date(at).toISOString().slice(0, 10);
      data[id][night] = { price: 1500, min_length_of_stay: 2, available: 1 };
    }
  }
  return Response.json({ data });
}

export function answerSmoobu(input, init) {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const mode = smoobuMode.getStore() ?? "ok";
  if (!request.headers.get("x-signature")) return Response.json({}, { status: 401 });
  if (url.pathname === "/api/rates" && request.method === "GET") return rates(url);
  if (url.pathname !== "/api/reservations" || request.method !== "GET") {
    return Response.json({}, { status: 404 });
  }
  if (mode === "down") return Response.json({ detail: "unavailable" }, { status: 500 });

  const from = url.searchParams.get("departureFrom") ?? "";
  const to = url.searchParams.get("departureTo") ?? "9999-12-31";
  const found = reservations()
    .filter((r) => r.departure >= from && r.departure <= to)
    .map((r) => (mode === "withheld" ? { ...r, "guest-name": "", email: "", phone: "" } : r));
  const page = Number(url.searchParams.get("page") ?? 1);

  return Response.json({
    page,
    page_size: PAGE_SIZE,
    page_count: Math.ceil(found.length / PAGE_SIZE),
    total_items: found.length,
    bookings: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  });
}
