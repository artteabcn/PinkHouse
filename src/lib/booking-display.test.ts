import { describe, expect, it } from "vitest";
import {
  bookingState,
  depositReceived,
  formatReceivedAt,
  formatStayDate,
  telHref,
  whatsappHref,
} from "./booking-display";

describe("bookingState", () => {
  it.each([
    ["paid", 101, "Deposit paid", "ok"],
    ["paid", null, "Deposit paid, check Smoobu", "warn"],
    ["authorized", 101, "Deposit not captured", "warn"],
    ["refunded", 101, "Refunded", "muted"],
    ["failed", 101, "Payment failed, check Smoobu", "warn"],
    ["failed", null, "Failed", "muted"],
    ["pending", 101, "Payment not recorded", "warn"],
    ["pending", null, "Not completed", "muted"],
  ] as const)("%s with Smoobu number %s", (paymentStatus, smoobuReservationId, label, tone) => {
    expect(bookingState({ paymentStatus, smoobuReservationId, status: "pending" })).toEqual({
      label,
      tone,
    });
  });
});

describe("depositReceived", () => {
  it("ignores the amount written before the payment is captured", () => {
    expect(depositReceived({ paymentStatus: "pending", amountPaid: 1300 })).toBeNull();
    expect(depositReceived({ paymentStatus: "paid", amountPaid: 1300 })).toBe(1300);
  });
});

describe("phone links", () => {
  it("strips spacing for tel: links", () => {
    expect(telHref("+66 (81) 234-5678")).toBe("tel:+66812345678");
    expect(telHref("+49 (0)151 234 5678")).toBe("tel:+491512345678");
    expect(telHref("(0)81 234 5678")).toBe("tel:0812345678");
  });

  it("links WhatsApp only for numbers with a country code", () => {
    expect(whatsappHref("+33 6 12 34 56 78")).toBe("https://wa.me/33612345678");
    expect(whatsappHref("0041 79 123 45 67")).toBe("https://wa.me/41791234567");
    expect(whatsappHref("+44 (0)20 7946 0958")).toBe("https://wa.me/442079460958");
    expect(whatsappHref("081 234 5678")).toBeNull();
    expect(whatsappHref("call me")).toBeNull();
  });
});

describe("dates", () => {
  it("keeps the stay on its calendar day", () => {
    expect(formatStayDate("2027-01-05")).toBe("Tue, 5 Jan 2027");
  });

  it("reads the database timestamp as UTC and shows Koh Samui time", () => {
    expect(formatReceivedAt("2026-12-01 20:30:00")).toBe("2 Dec 2026, 03:30");
    expect(formatReceivedAt("2026-12-01T20:30:00.000Z")).toBe("2 Dec 2026, 03:30");
  });

  it("shows unreadable values as they are", () => {
    expect(formatStayDate("soon")).toBe("soon");
    expect(formatReceivedAt("unknown")).toBe("unknown");
  });
});
