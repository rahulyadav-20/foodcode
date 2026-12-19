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

/** What the customer is told while the food is cooking. */
export function readyIn(since: string, minutes: number, now = Date.now()): string {
  const left = Math.ceil((Date.parse(since) + minutes * 60_000 - now) / 60_000);
  return left > 0 ? `Ready in about ${left} ${left === 1 ? "minute" : "minutes"}.` : "Almost ready.";
}
