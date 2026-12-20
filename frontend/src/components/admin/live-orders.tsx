"use client";

import { Bell, BellOff, Bike, CalendarDays, ReceiptText, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Watch } from "@/lib/auth/roles";
import type { News } from "@/lib/live";
import { startAlarm, startSiren } from "@/lib/siren";
import { createClient } from "@/lib/supabase/browser";

const PREFERENCE = "fc-alert-sound";
const ALERT = "flex min-h-11 items-center rounded-lg px-3 font-bold text-white max-sm:px-2 max-sm:text-sm";
const ORDERS_ALERT = `${ALERT} bg-[#b3261e]`;
const BOOKINGS_ALERT = `${ALERT} bg-[#1b64be]`;
const STOP =
  "flex min-h-11 items-center gap-2 rounded-lg border-2 border-[#b3261e] bg-white px-3 text-sm font-bold text-[#b3261e]";

/**
 * Watches for changes to orders and tables. It refreshes the screen at once, and
 * rings for each new order or booking: unanswered ones at the counter, accepted
 * orders in the kitchen, which also hears when a cooking time runs out. A rider
 * hears of food to pick up and of a delivery given to them.
 *
 * The siren goes on until what set it off has been dealt with, on any device,
 * or someone presses "Stop siren". A phone that can vibrate joins in once the
 * siren turns loud.
 */
export function LiveOrders({ watch }: { watch: Watch }) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [bookings, setBookings] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const [ringing, setRinging] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const stopSiren = useRef<(() => void) | null>(null);
  // What the siren is going for.
  const ringingFor = useRef<string[]>([]);

  const quiet = useCallback(() => {
    stopSiren.current?.();
    stopSiren.current = null;
    ringingFor.current = [];
    setRinging(false);
  }, []);

  // Browsers only allow sound after a touch or click on the page.
  const startSound = async () => {
    audio.current ??= new AudioContext();
    await audio.current.resume();
    const running = audio.current.state === "running";
    setSoundOn(running);
    return running;
  };

  useEffect(() => {
    let wanted = false;
    try {
      wanted = window.localStorage.getItem(PREFERENCE) === "on";
    } catch {
      // No storage: the staff member turns it on each visit.
    }
    if (!wanted) return;
    const onTouch = (event: PointerEvent) => {
      // The bell does this itself: here too, that same press would turn sound off.
      if (!bell.current?.contains(event.target as Node)) void startSound();
    };
    window.addEventListener("pointerdown", onTouch, { once: true });
    return () => window.removeEventListener("pointerdown", onTouch);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let seen: Set<string> | null = null;
    let lastPing: number | null = null;
    let asked = 0;
    let heard = 0;

    const sound = (fresh: string[], waiting: Set<string>) => {
      ringingFor.current = ringingFor.current.filter((id) => waiting.has(id));
      if (!ringingFor.current.length) quiet();
      const context = audio.current;
      if (!fresh.length || context?.state !== "running") return;
      // A delivery still cooking needs nothing done yet: a short ring is enough.
      const urgent = fresh.filter((id) => !id.startsWith("mine "));
      if (urgent.length) {
        ringingFor.current.push(...urgent);
        stopSiren.current ??= startAlarm(context);
        setRinging(true);
      } else if (!stopSiren.current) {
        startAlarm(context, 10);
      }
    };

    const look = async () => {
      const turn = ++asked;
      // Signed out, the answer is a redirect to the login page: not followed.
      const answer = await fetch("/admin/live", { cache: "no-store", redirect: "manual" }).catch(() => null);
      if (!answer?.ok) return;
      const news = (await answer.json()) as News;
      // An answer that was overtaken would undo a newer one.
      if (stopped || turn < heard) return;
      heard = turn;
      const ids = news.orders;
      const all = [...ids, ...news.bookings];
      const fresh = seen ? all.filter((id) => !seen!.has(id)) : [];
      seen = new Set(all);
      sound(fresh, seen);
      // A rider's number is the food waiting for them.
      // The kitchen's number is the new orders alone.
      setCount(
        watch === "rider"
          ? ids.filter((id) => id.startsWith("ready ")).length
          : ids.filter((id) => !id.startsWith("late ")).length,
      );
      setBookings(news.bookings.length);
      // Something changed since the last look: read the screen again.
      if (lastPing !== null && news.ping !== lastPing) router.refresh();
      lastPing = news.ping;
    };

    const channel = supabase?.channel("order-pings");
    void (async () => {
      const session = (await supabase?.auth.getSession())?.data.session;
      if (stopped) return;
      if (supabase && channel && session) {
        await supabase.realtime.setAuth(session.access_token);
        channel
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_pings" }, () => void look())
          .subscribe();
      }
      await look();
    })();
    // Every few seconds where there is no live connection, and in case one drops.
    const timer = setInterval(() => void look(), supabase ? 10_000 : 4_000);

    return () => {
      stopped = true;
      clearInterval(timer);
      if (channel) void supabase?.removeChannel(channel);
      quiet();
    };
  }, [router, watch, quiet]);

  const toggle = async () => {
    let on = false;
    if (soundOn) {
      quiet();
      await audio.current?.suspend();
      setSoundOn(false);
    } else {
      on = await startSound();
      // A short taste of it, so they know what to listen for.
      if (on && audio.current) startSiren(audio.current, 2);
    }
    try {
      window.localStorage.setItem(PREFERENCE, on ? "on" : "off");
    } catch {
      // Not remembered, but works now.
    }
  };

  const href = { counter: "/admin/orders", kitchen: "/admin/kitchen", rider: "/admin/deliveries" }[watch];
  const words = watch === "rider" ? " to pick up" : ` new ${count === 1 ? "order" : "orders"}`;
  const nothing = watch === "rider" ? "Nothing to pick up" : "No new orders";
  const NewsIcon = watch === "rider" ? Bike : ReceiptText;
  // Sits in the top bar: the alerts, then the sound button.
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        {/* "No new orders" is for wide screens: a phone's bar has no room for it. */}
        <Link
          href={href}
          prefetch={false}
          role="status"
          data-testid="new-orders"
          className={count ? ORDERS_ALERT : "flex min-h-11 items-center text-sm text-muted-foreground max-sm:sr-only"}
        >
          {count ? (
            <>
              <NewsIcon aria-hidden="true" className="mr-1.5 size-4 sm:hidden" />
              {/* One span, so the pill keeps the space before the words. */}
              <span>
                {count}
                <span className="max-sm:sr-only">{words}</span>
              </span>
            </>
          ) : (
            nothing
          )}
        </Link>
        {bookings ? (
          <Link href="/admin/bookings" prefetch={false} role="status" className={BOOKINGS_ALERT}>
            <CalendarDays aria-hidden="true" className="mr-1.5 size-4 sm:hidden" />
            <span>
              {bookings}
              <span className="max-sm:sr-only"> new {bookings === 1 ? "booking" : "bookings"}</span>
            </span>
          </Link>
        ) : null}
        {ringing ? (
          <button type="button" onClick={quiet} className={STOP}>
            <VolumeX aria-hidden="true" className="size-4" />
            <span>
              Stop <span className="max-sm:sr-only">siren</span>
            </span>
          </button>
        ) : null}
      </div>
      <button
        ref={bell}
        type="button"
        onClick={() => void toggle()}
        aria-pressed={soundOn}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold"
      >
        {soundOn ? <Bell aria-hidden="true" className="size-4" /> : <BellOff aria-hidden="true" className="size-4" />}
        {/* Only the bell on smaller screens, to leave room for the alerts. */}
        <span className="max-md:sr-only">{soundOn ? "Sound on" : "Turn sound on"}</span>
      </button>
    </>
  );
}
