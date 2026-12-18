import { startOfDayIST } from "@/lib/orders/time";

export const PERIODS = [
  { key: "1d", label: "1D", days: 1, words: "today" },
  { key: "3d", label: "3D", days: 3, words: "the last 3 days" },
  { key: "7d", label: "7D", days: 7, words: "the last 7 days" },
  { key: "30d", label: "30D", days: 30, words: "the last 30 days" },
] as const;

export type Period = (typeof PERIODS)[number];

export const periodFor = (key: unknown): Period => PERIODS.find((period) => period.key === key) ?? PERIODS[2];

const DAY = 86_400_000;

/**
 * Whole Indian days ending now, and the same stretch just before them, up to the
 * same time of day, so that today is compared fairly.
 */
export function periodRange(days: number, now = new Date()) {
  const from = Date.parse(startOfDayIST(now)) - (days - 1) * DAY;
  const span = days * DAY;
  const iso = (time: number) => new Date(time).toISOString();
  return { from: iso(from), to: iso(now.getTime()), previousFrom: iso(from - span), previousTo: iso(now.getTime() - span) };
}

/** The first Indian date in the period, for things recorded by date. */
export const dateIn = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** How much more or less, in percent. Null when there is nothing to compare with. */
export function growth(now: number, before: number): number | null {
  return before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
}
