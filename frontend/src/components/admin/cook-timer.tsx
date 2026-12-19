"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 1_000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 1_000) * 1_000;

/** 90000 -> "1:30". */
const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** Counts down an order's cooking time, and turns red once it has run out. */
export function CookTimer({ since, minutes, className }: { since: string; minutes: number; className?: string }) {
  const time = useSyncExternalStore(subscribe, now, () => 0);
  if (!time) return null;
  const total = minutes * 60_000;
  const left = Math.min(total, Date.parse(since) + total - time);
  const late = left <= 0;
  return (
    <div className="flex flex-col gap-1">
      <p role="timer" className={cn("font-extrabold tabular-nums", late && "text-destructive", className)}>
        {late ? `Time up: ${clock(-left)} over` : `${clock(left)} left`}
      </p>
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", late ? "bg-destructive" : "bg-tone")}
          style={{ width: `${late ? 100 : 100 - (left / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
