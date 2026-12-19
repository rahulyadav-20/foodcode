import { formatPaise } from "./money";

/** The restaurant's own discount. The owner switches it on and off. A maximum of 0 is no limit. */
export type Discount = { enabled: boolean; percent: number; maxPaise: number; minPaise: number };

/** From the `discount` setting, which may not be there yet. */
export function discountFrom(value: unknown): Discount {
  const setting = value as { enabled?: unknown; percent?: unknown; max_paise?: unknown; min_paise?: unknown } | null | undefined;
  const whole = (entry: unknown) => (typeof entry === "number" && entry > 0 ? Math.trunc(entry) : 0);
  const percent = Math.min(90, whole(setting?.percent));
  return {
    enabled: setting?.enabled === true && percent > 0,
    percent,
    maxPaise: whole(setting?.max_paise),
    minPaise: whole(setting?.min_paise),
  };
}

/** What comes off a food total. The database works it out the same way when the order is placed. */
export function discountOffPaise(foodPaise: number, { enabled, percent, maxPaise, minPaise }: Discount): number {
  if (!enabled || foodPaise < minPaise) return 0;
  const off = Math.floor((foodPaise * percent) / 100);
  return maxPaise ? Math.min(off, maxPaise) : off;
}

/** A bill gets one discount: the coupon only if it saves more than the restaurant's own. */
export function oneDiscount(ownPaise: number, couponPaise: number): { ownPaise: number; couponPaise: number } {
  return couponPaise > ownPaise ? { ownPaise: 0, couponPaise } : { ownPaise, couponPaise: 0 };
}

/** "10% off food up to ₹100, on bills of ₹500 or more". */
export function discountText({ percent, maxPaise, minPaise }: Discount): string {
  const limit = maxPaise ? ` up to ${formatPaise(maxPaise)}` : "";
  const smallest = minPaise ? `${maxPaise ? "," : ""} on bills of ${formatPaise(minPaise)} or more` : "";
  return `${percent}% off food${limit}${smallest}`;
}

/** "Discount (10% up to ₹100)", for a line on a bill. */
export function discountLabel({ percent, maxPaise }: Discount): string {
  return `Discount (${percent}%${maxPaise ? ` up to ${formatPaise(maxPaise)}` : ""})`;
}
