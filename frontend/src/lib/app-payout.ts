/**
 * What a delivery app keeps from an order, and what it pays the restaurant. The
 * database works it out again, the same way, when the order is saved
 * (app_payout), so the counter can show it before that.
 */
import type { DeliveryApp } from "@/lib/orders/status";

/** Shares are in hundredths of a percent: 2600 is 26%. */
export type AppRate = { commission: number; on: "order" | "item"; paymentFee: number };
export type AppRates = { gst: number; feeTax: number; tds: number; apps: Record<DeliveryApp, AppRate | null> };

/** In paise. */
export type Payout = {
  itemTotal: number;
  gst: number;
  commission: number;
  paymentFee: number;
  feeTax: number;
  tds: number;
  payout: number;
};

const share = (paise: number, hundredths: number) => Math.round((paise * hundredths) / 10_000);
const whole = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isInteger(value) ? value : fallback);

/** The "app_rates" setting. An app with no rates stays unknown: none are guessed. */
export function ratesFrom(value: unknown): AppRates {
  const all = (value ?? {}) as Record<string, unknown>;
  const rate = (app: DeliveryApp): AppRate | null => {
    const row = all[app] as { commission?: unknown; on?: unknown; payment_fee?: unknown } | null | undefined;
    return row && typeof row.commission === "number"
      ? { commission: whole(row.commission), on: row.on === "order" ? "order" : "item", paymentFee: whole(row.payment_fee) }
      : null;
  };
  return {
    gst: whole(all.gst, 500),
    feeTax: whole(all.fee_tax, 1800),
    tds: whole(all.tds, 10),
    apps: { swiggy: rate("swiggy"), zomato: rate("zomato"), toing: rate("toing") },
  };
}

/** From the order value: what the app's customer paid, GST included. */
export function appPayout(app: DeliveryApp, value: number, rates: AppRates): Payout | null {
  const rate = rates.apps[app];
  if (!rate) return null;
  const itemTotal = Math.round((value * 10_000) / (10_000 + rates.gst));
  const base = rate.on === "order" ? value : itemTotal;
  const commission = share(base, rate.commission);
  const paymentFee = share(base, rate.paymentFee);
  const feeTax = share(commission + paymentFee, rates.feeTax);
  const tds = share(itemTotal, rates.tds);
  return {
    itemTotal,
    gst: value - itemTotal,
    commission,
    paymentFee,
    feeTax,
    tds,
    payout: itemTotal - commission - paymentFee - feeTax - tds,
  };
}

/** The sums saved with an order. Null if the app had no rates then. */
export function payoutFrom(value: unknown): Payout | null {
  const row = value as Record<string, unknown> | null | undefined;
  if (!row || typeof row.payout !== "number") return null;
  return {
    itemTotal: whole(row.item_total),
    gst: whole(row.gst),
    commission: whole(row.commission),
    paymentFee: whole(row.payment_fee),
    feeTax: whole(row.fee_tax),
    tds: whole(row.tds),
    payout: row.payout,
  };
}
