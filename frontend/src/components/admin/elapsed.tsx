"use client";

import { useSyncExternalStore } from "react";

const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 5_000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 30_000) * 30_000;

/** Minutes since a moment, kept up to date. */
export function Elapsed({ since }: { since: string }) {
  const time = useSyncExternalStore(subscribe, now, () => 0);
  if (!time) return null;
  const minutes = Math.max(0, Math.floor((time - Date.parse(since)) / 60_000));
  return (
    <span className={minutes >= 20 ? "font-bold text-destructive" : "font-semibold"}>
      {minutes < 1 ? "Just now" : `${minutes} min`}
    </span>
  );
}
