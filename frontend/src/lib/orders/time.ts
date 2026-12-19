/** Times are shown, and days are counted, in Indian time. */

const IST_OFFSET = 5.5 * 3_600_000;

/** Midnight in India, as an ISO time, for the day that `now` falls in. */
export function startOfDayIST(now = new Date()): string {
  const local = new Date(now.getTime() + IST_OFFSET);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST_OFFSET).toISOString();
}

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" });

export const formatClock = (iso: string) => clock.format(new Date(iso));

/** What the customer is told while the food is cooking. */
export function readyIn(since: string, minutes: number, now = Date.now()): string {
  const left = Math.ceil((Date.parse(since) + minutes * 60_000 - now) / 60_000);
  return left > 0 ? `Ready in about ${left} ${left === 1 ? "minute" : "minutes"}.` : "Almost ready.";
}
