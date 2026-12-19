/**
 * Times are shown in Indian time. The restaurant is open late, so its day ends at
 * 3 in the morning: an order at 1 am belongs to the evening before.
 */
const IST_OFFSET = 5.5 * 3_600_000;
/** The same as business_date() in the database. */
const DAY_ENDS_AT_HOUR = 3;
const SHIFT = IST_OFFSET - DAY_ENDS_AT_HOUR * 3_600_000;

/** The restaurant's date for a moment, as YYYY-MM-DD. */
export const businessDate = (at: Date | string = new Date()) =>
  new Date(new Date(at).getTime() + SHIFT).toISOString().slice(0, 10);

/** When that day began, as an ISO time: 3 am in India. */
export function startOfBusinessDay(now = new Date()): string {
  return new Date(Date.parse(`${businessDate(now)}T00:00:00Z`) - SHIFT).toISOString();
}

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" });

export const formatClock = (iso: string) => clock.format(new Date(iso));

/** 90000 -> "1:30". */
export function minutesSeconds(ms: number): string {
  const seconds = Math.floor(ms / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** How long an order still has to cook, in milliseconds. */
export function cookingLeft(since: string, minutes: number, now = Date.now()): number {
  const total = minutes * 60_000;
  return Math.min(total, Math.max(0, Date.parse(since) + total - now));
}

/** What the customer is told while the food is cooking. */
export function readyIn(since: string, minutes: number, now = Date.now()): string {
  const left = Math.ceil((Date.parse(since) + minutes * 60_000 - now) / 60_000);
  return left > 0 ? `Ready in about ${left} ${left === 1 ? "minute" : "minutes"}.` : "Almost ready.";
}

const india = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * The same rule as the database's is_open, which checks again when an order is
 * sent. No hours means always open; closing past midnight is allowed.
 */
export function openAt(hours: { open: string; close: string } | null, now = new Date()): boolean {
  if (!hours) return true;
  const minutes = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute;
  };
  const [at, opens, shuts] = [india.format(now), hours.open, hours.close].map(minutes);
  return shuts > opens ? at >= opens && at < shuts : at >= opens || at < shuts;
}
