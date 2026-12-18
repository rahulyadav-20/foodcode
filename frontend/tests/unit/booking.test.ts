import { describe, expect, it } from "vitest";

import { placeTables } from "@/lib/booking/floor";
import { dateIST, firstSlot, slotTimes, startsAt, timesOn } from "@/lib/booking/slots";
import { bookingError } from "@/lib/booking/status";
import { webBookingSchema } from "@/lib/validation";

describe("booking times", () => {
  it("offers half hours that leave an hour before closing", () => {
    expect(slotTimes({ open: "12:00", close: "15:00" })).toEqual(["12:00", "12:30", "13:00", "13:30", "14:00"]);
  });

  it("follows hours past midnight, and treats equal times as all day", () => {
    const late = slotTimes({ open: "22:00", close: "01:30" });
    expect(late).toEqual(["00:00", "00:30", "22:00", "22:30", "23:00", "23:30"]);
    expect(slotTimes({ open: "00:00", close: "00:00" })).toHaveLength(48);
  });

  it("uses Indian dates and drops times that have passed", () => {
    // 6:30 pm in London on the 19th is already the 20th in India.
    const now = new Date("2026-12-19T18:30:00Z");
    expect(dateIST(now)).toBe("2026-12-20");
    const hours = { open: "12:00", close: "23:30" };
    const afternoon = new Date("2026-12-19T13:10:00+05:30");
    expect(timesOn("2026-12-19", hours, afternoon)[0]).toBe("13:30");
    expect(firstSlot(hours, afternoon)).toEqual({ date: "2026-12-19", time: "14:00" });
    expect(firstSlot(hours, new Date("2026-12-19T23:00:00+05:30"))).toEqual({ date: "2026-12-20", time: "12:00" });
    expect(new Date(startsAt("2026-12-19", "20:00")).toISOString()).toBe("2026-12-19T14:30:00.000Z");
  });
});

describe("the floor plan", () => {
  it("keeps two tables out of the same square", () => {
    const placed = placeTables([
      { x: 4, y: 1 },
      { x: 4, y: 1 },
      { x: 1, y: 2 },
    ]);
    expect(placed.map(({ x, y }) => [x, y])).toEqual([
      [4, 1],
      [1, 2],
      [2, 2],
    ]);
  });
});

describe("booking forms", () => {
  const form = {
    key: "22222222-2222-4222-8222-222222222222",
    date: "2026-12-20",
    time: "20:00",
    guests: 2,
    tableId: "11111111-1111-4111-8111-111111111111",
    name: "Asha",
    phone: "88888 88888",
    occasion: "",
    requests: "",
    marketing: false,
  };

  it("checks what is sent", () => {
    expect(webBookingSchema.parse(form).phone).toBe("+918888888888");
    for (const wrong of [{ guests: 0 }, { time: "25:00" }, { date: "tomorrow" }, { tableId: "" }, { phone: "1" }]) {
      expect(webBookingSchema.safeParse({ ...form, ...wrong }).success, JSON.stringify(wrong)).toBe(false);
    }
  });

  it("never shows a code to a guest", () => {
    expect(bookingError("table_taken")).toContain("just been taken");
    expect(bookingError("xyz")).toBe("Something went wrong. Please try again.");
  });
});
