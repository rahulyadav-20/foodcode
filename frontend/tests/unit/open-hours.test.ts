import { expect, test } from "vitest";

import { openAt } from "../../src/lib/orders/time";

/** A time of day in India. */
const at = (time: string) => new Date(`2026-07-01T${time}:00+05:30`);

test("open from the opening minute up to, not at, the closing minute", () => {
  const day = { open: "11:00", close: "23:00" };
  expect(["10:59", "11:00", "22:59", "23:00"].map((time) => openAt(day, at(time)))).toEqual([false, true, true, false]);
});

test("hours that run past midnight", () => {
  const night = { open: "17:00", close: "02:00" };
  expect(["16:59", "17:00", "00:00", "01:59", "02:00"].map((time) => openAt(night, at(time)))).toEqual([
    false,
    true,
    true,
    true,
    false,
  ]);
});

test("always open when the hours do not decide", () => {
  expect(openAt(null, at("03:00"))).toBe(true);
});
