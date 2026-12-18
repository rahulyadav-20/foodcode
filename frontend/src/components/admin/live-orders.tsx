"use client";

import { createBrowserClient } from "@supabase/ssr";
import { Bell, BellOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

const PREFERENCE = "fc-alert-sound";
const ALERT = "flex min-h-11 items-center rounded-lg bg-primary px-3 font-bold text-primary-foreground";

/** Two short notes, made by the browser, so no sound file is needed. */
function beep(context: AudioContext) {
  [880, 1320].forEach((frequency, i) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = context.currentTime + i * 0.22;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.22);
  });
}

/**
 * Watches for changes to orders and tables. It refreshes the screen at once, and
 * rings for each new order or booking: waiting ones at the counter, accepted
 * orders in the kitchen.
 */
export function LiveOrders({ watch }: { watch: "counter" | "kitchen" }) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [bookings, setBookings] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const audio = useRef<AudioContext | null>(null);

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
    const onTouch = () => void startSound();
    window.addEventListener("pointerdown", onTouch, { once: true });
    return () => window.removeEventListener("pointerdown", onTouch);
  }, []);

  useEffect(() => {
    const supabase = createBrowserClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseKey);
    let stopped = false;
    let seen: Set<string> | null = null;
    let lastPing: number | null = null;

    const newOrders = async (): Promise<string[] | null> => {
      if (watch === "counter") {
        const { data } = await supabase.from("orders").select("id").eq("status", "waiting");
        return data?.map((order) => order.id) ?? null;
      }
      const { data } = await supabase.rpc("kitchen_orders");
      return data ? (data as { id: string; status: string }[]).filter((o) => o.status === "accepted").map((o) => o.id) : null;
    };

    const newBookings = async (): Promise<string[] | null> => {
      if (watch === "kitchen") return [];
      const { data } = await supabase
        .from("reservations")
        .select("id")
        .eq("status", "pending")
        .gt("ends_at", new Date().toISOString());
      return data?.map((booking) => booking.id) ?? null;
    };

    const look = async () => {
      const [ids, requests, ping] = await Promise.all([
        newOrders(),
        newBookings(),
        supabase.from("order_pings").select("id").order("id", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (stopped || !ids || !requests) return;
      const all = [...ids, ...requests];
      if (seen && all.some((id) => !seen!.has(id)) && audio.current?.state === "running") beep(audio.current);
      seen = new Set(all);
      setCount(ids.length);
      setBookings(requests.length);
      // Something changed since the last look: read the screen again.
      const latest = ping.data?.id ?? 0;
      if (lastPing !== null && latest !== lastPing) router.refresh();
      lastPing = latest;
    };

    const channel = supabase.channel("order-pings");
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (stopped || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_pings" }, () => void look())
        .subscribe();
      await look();
    })();
    // In case the live connection drops.
    const timer = setInterval(() => void look(), 10_000);

    return () => {
      stopped = true;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [router, watch]);

  const toggle = async () => {
    let on = false;
    if (soundOn) {
      await audio.current?.suspend();
      setSoundOn(false);
    } else {
      on = await startSound();
      if (on && audio.current) beep(audio.current);
    }
    try {
      window.localStorage.setItem(PREFERENCE, on ? "on" : "off");
    } catch {
      // Not remembered, but works now.
    }
  };

  const href = watch === "counter" ? "/admin/orders" : "/admin/kitchen";
  return (
    <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={href}
            prefetch={false}
            role="status"
            data-testid="new-orders"
            className={count ? ALERT : "flex min-h-11 items-center text-sm text-muted-foreground"}
          >
            {count ? `${count} new ${count === 1 ? "order" : "orders"}` : "No new orders"}
          </Link>
          {bookings ? (
            <Link href="/admin/bookings" prefetch={false} role="status" className={ALERT}>
              {bookings} new {bookings === 1 ? "booking" : "bookings"}
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void toggle()}
          aria-pressed={soundOn}
          className="flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold"
        >
          {soundOn ? <Bell aria-hidden="true" className="size-4" /> : <BellOff aria-hidden="true" className="size-4" />}
          {soundOn ? "Sound on" : "Turn sound on"}
        </button>
      </div>
    </div>
  );
}
