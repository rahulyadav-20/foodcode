"use client";

import { useSyncExternalStore } from "react";

const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 5_000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 30_000) * 30_000;

/** Shows its words once something has waited too long, without a reload. */
export function Overdue({ since, minutes, children }: { since: string; minutes: number; children: React.ReactNode }) {
  const time = useSyncExternalStore(subscribe, now, () => 0);
  if (!time || time - Date.parse(since) < minutes * 60_000) return null;
  return <p className="font-semibold text-destructive">{children}</p>;
}
