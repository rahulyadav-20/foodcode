/** Booking times. All of them are Indian time, whatever the visitor's clock says. */

export type Hours = { open: string; close: string } | null;

const IST_OFFSET = 5.5 * 3_600_000;
const STEP = 30;

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** The database applies the same rule: hours may run past midnight, equal means all day. */
function openAt(hours: Hours, at: number) {
  if (!hours) return true;
  const open = minutes(hours.open);
  const close = minutes(hours.close);
  const time = at % 1440;
  return close > open ? time >= open && time < close : time >= open || time < close;
}

/** Every half hour that leaves at least an hour before closing. */
export function slotTimes(hours: Hours): string[] {
  const times = [];
  for (let at = 0; at < 1440; at += STEP) {
    if (openAt(hours, at) && openAt(hours, at + 59)) times.push(clock(at));
  }
  return times;
}

/** "2026-12-19" in India. */
export const dateIST = (now: Date) => new Date(now.getTime() + IST_OFFSET).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const startsAt = (date: string, time: string) => `${date}T${time}:00+05:30`;

/** The times that can still be booked on a day. */
export function timesOn(date: string, hours: Hours, now: Date): string[] {
  return slotTimes(hours).filter((time) => Date.parse(startsAt(date, time)) > now.getTime());
}

/** The first day with a time left, and that time: what the form starts with. */
export function firstSlot(hours: Hours, now: Date): { date: string; time: string } {
  const today = dateIST(now);
  // Half an hour's notice.
  const soon = new Date(now.getTime() + 30 * 60_000);
  for (const date of [today, addDays(today, 1)]) {
    const [time] = timesOn(date, hours, soon);
    if (time) return { date, time };
  }
  return { date: addDays(today, 1), time: "19:00" };
}

const when = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** "Sat, 19 Dec, 8:00 pm" */
export const formatWhen = (iso: string) => when.format(new Date(iso));
