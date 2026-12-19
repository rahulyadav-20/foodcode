"use client";

import { useEffect, useState } from "react";

import { minutesSeconds } from "@/lib/orders/time";

/**
 * The customer's waiting time, large, counting down once cooking has started.
 * `left` is worked out by the server, so a phone with a wrong clock still shows
 * it right; give it as the `key` too, to start again from a new one. Null before
 * cooking starts.
 */
export function WaitTime({ minutes, left }: { minutes: number; left: number | null }) {
  const [now, setNow] = useState(left);

  useEffect(() => {
    if (left === null) return;
    const until = performance.now() + left;
    const timer = setInterval(() => setNow(Math.max(0, until - performance.now())), 250);
    return () => clearInterval(timer);
  }, [left]);

  // Time is up: the line below says it is almost ready.
  if (now === 0) return null;
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <p className="text-sm font-bold tracking-[0.2em] text-white/80 uppercase">Waiting time</p>
      <p role="timer" className="font-display text-6xl font-bold text-gold tabular-nums">
        {now === null ? `${minutes} min` : minutesSeconds(now)}
      </p>
      {now === null ? null : (
        <div aria-hidden="true" className="h-2 w-full max-w-64 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-gold" style={{ width: `${100 - (now / (minutes * 60_000)) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
