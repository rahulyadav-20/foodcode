import { describe, expect, it } from "vitest";

import { appPayout, payoutFrom, ratesFrom } from "@/lib/app-payout";
import { channelsFrom, toggleChannel } from "@/lib/reports/channels";
import { appRatesSchema } from "@/lib/validation";

/** As saved for the restaurant, from its Swiggy and Toing payout screens. */
const rates = ratesFrom({
  gst: 500,
  fee_tax: 1800,
  tds: 10,
  swiggy: { commission: 2600, on: "order", payment_fee: 0 },
  toing: { commission: 1500, on: "item", payment_fee: 200 },
  zomato: null,
});

describe("what a delivery app pays", () => {
  it("is the Swiggy screen's payout for its order value", () => {
    expect(appPayout("swiggy", 37590, rates)).toEqual({
      itemTotal: 35800,
      gst: 1790,
      commission: 9773,
      paymentFee: 0,
      feeTax: 1759,
      tds: 36,
      payout: 24232,
    });
  });

  it("is the Toing screen's payout for its order value", () => {
    expect(appPayout("toing", 32525, rates)).toEqual({
      itemTotal: 30976,
      gst: 1549,
      commission: 4646,
      paymentFee: 620,
      feeTax: 948,
      tds: 31,
      payout: 24731,
    });
  });

  it("is not guessed for an app with no rates", () => {
    expect(appPayout("zomato", 30000, rates)).toBeNull();
    expect(ratesFrom(null).apps).toEqual({ swiggy: null, zomato: null, toing: null });
  });

  it("is read back from a saved order", () => {
    const saved = { item_total: 35800, gst: 1790, commission: 9773, payment_fee: 0, fee_tax: 1759, tds: 36, payout: 24232 };
    expect(payoutFrom(saved)).toEqual(appPayout("swiggy", 37590, rates));
    expect(payoutFrom(null)).toBeNull();
  });
});

describe("the rates typed in Settings", () => {
  const app = { commission: "", on: "item", paymentFee: "" };
  const typed = {
    gst: "5",
    feeTax: "18",
    tds: "0.1",
    swiggy: { commission: "26", on: "order", paymentFee: "" },
    toing: { commission: "15", on: "item", paymentFee: "2" },
    zomato: app,
  };

  it("are kept in hundredths of a percent, and an empty commission means not known", () => {
    expect(appRatesSchema.parse(typed)).toEqual({
      gst: 500,
      feeTax: 1800,
      tds: 10,
      swiggy: { commission: 2600, on: "order", payment_fee: 0 },
      toing: { commission: 1500, on: "item", payment_fee: 200 },
      zomato: null,
    });
  });

  it("refuse what is not a percent, naming the box", () => {
    for (const commission of ["101", "-1", "abc", "2.555"]) {
      const result = appRatesSchema.safeParse({ ...typed, swiggy: { ...typed.swiggy, commission } });
      expect(result.error?.issues[0].message, commission).toContain("Swiggy commission");
    }
    expect(appRatesSchema.safeParse({ ...typed, tds: "" }).success).toBe(false);
  });
});

describe("the channels a report is asked for", () => {
  it("come from the address in a fixed order, ignoring anything unknown", () => {
    expect(channelsFrom("toing,dine_in,nonsense,toing")).toEqual(["dine_in", "toing"]);
    expect(channelsFrom(undefined)).toEqual([]);
    expect(channelsFrom(["swiggy"])).toEqual([]);
  });

  it("can be turned on and off, and all of them means all orders", () => {
    expect(toggleChannel(["swiggy"], "dine_in")).toEqual(["dine_in", "swiggy"]);
    expect(toggleChannel(["swiggy"], "swiggy")).toEqual([]);
    expect(toggleChannel(["dine_in", "takeaway", "delivery", "swiggy", "zomato"], "toing")).toEqual([]);
  });
});
