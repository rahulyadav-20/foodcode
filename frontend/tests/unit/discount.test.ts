import { describe, expect, it } from "vitest";

import { discountFrom, discountOffPaise, discountText, oneDiscount } from "@/lib/discount";
import { readyIn } from "@/lib/orders/time";

const deal = { enabled: true, percent: 10, maxPaise: 0, minPaise: 0 };

describe("the discount", () => {
  it("is off when the setting is missing, switched off or says nothing", () => {
    expect(discountFrom(undefined).enabled).toBe(false);
    expect(discountFrom({ enabled: false, percent: 10 }).enabled).toBe(false);
    expect(discountFrom({ enabled: true, percent: 0 }).enabled).toBe(false);
    expect(discountFrom({ enabled: true, percent: "10", max_paise: -5 })).toEqual({
      enabled: false,
      percent: 0,
      maxPaise: 0,
      minPaise: 0,
    });
    expect(discountOffPaise(50000, { ...deal, enabled: false })).toBe(0);
  });

  it("never passes 90 percent", () => {
    expect(discountFrom({ enabled: true, percent: 100 }).percent).toBe(90);
  });

  it("rounds down to the paisa, as the database does, and stops at its limit", () => {
    expect(discountOffPaise(9999, { ...deal, percent: 15 })).toBe(1499);
    expect(discountOffPaise(200000, { ...deal, maxPaise: 10000 })).toBe(10000);
    expect(discountOffPaise(50000, { ...deal, maxPaise: 10000 })).toBe(5000);
  });

  it("starts at the smallest bill", () => {
    const rule = { ...deal, minPaise: 50000 };
    expect(discountOffPaise(49999, rule)).toBe(0);
    expect(discountOffPaise(50000, rule)).toBe(5000);
  });

  it("is said in words", () => {
    expect(discountText(deal)).toBe("10% off food");
    expect(discountText({ ...deal, minPaise: 50000 })).toBe("10% off food on bills of ₹500 or more");
    expect(discountText({ ...deal, maxPaise: 10000, minPaise: 50000 })).toBe("10% off food up to ₹100, on bills of ₹500 or more");
  });

  it("gives way to a coupon only when the coupon saves more", () => {
    expect(oneDiscount(5000, 3000)).toEqual({ ownPaise: 5000, couponPaise: 0 });
    expect(oneDiscount(3000, 3000)).toEqual({ ownPaise: 3000, couponPaise: 0 });
    expect(oneDiscount(3000, 5000)).toEqual({ ownPaise: 0, couponPaise: 5000 });
  });
});

describe("how long until the food is ready", () => {
  const since = "2026-12-19T10:00:00Z";
  const at = (minutes: number) => Date.parse(since) + minutes * 60_000;

  it("counts whole minutes up, and never goes below almost ready", () => {
    expect(readyIn(since, 10, at(0))).toBe("Ready in about 10 minutes.");
    expect(readyIn(since, 10, at(9.5))).toBe("Ready in about 1 minute.");
    expect(readyIn(since, 10, at(10))).toBe("Almost ready.");
    expect(readyIn(since, 10, at(30))).toBe("Almost ready.");
  });
});
