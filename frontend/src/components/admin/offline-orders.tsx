"use client";

import { CloudOff, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { placeBillOnly, placeCounterOrder } from "@/app/admin/(panel)/pos/actions";
import { Button } from "@/components/ui/button";
import { browserStore, parseSaved, prepareOffline, useOnline, useSavedText } from "@/lib/offline/browser";
import { clearRecent, payloadFor, removeOrder, retryOrder, syncAll, withTimeout, type Answer, type SavedOrder } from "@/lib/offline/queue";
import { orderError } from "@/lib/orders/status";

/** Sends one saved order the way the Counter would have. A thrown error means the website could not be reached. */
async function sendOne(order: SavedOrder): Promise<Answer> {
  const place = order.billOnly ? placeBillOnly : placeCounterOrder;
  const result = await withTimeout(place(payloadFor(order)), 20_000);
  if (result.ok) return { ok: true, orderNo: result.orderNo };
  // Signed out in the meantime: nothing is wrong with the order itself.
  if (result.message === orderError("not_allowed")) return { ok: false, message: result.message, signIn: true };
  return { ok: false, message: result.message };
}

/**
 * Counter orders that were taken without internet: shows them, and sends them as soon as the
 * website can be reached. It also keeps the Counter screen ready to open without internet.
 */
export function OfflineOrders() {
  const text = useSavedText();
  const state = useMemo(() => parseSaved(text), [text]);
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"" | "network" | "signin">("");
  const running = useRef(false);
  // The effect below puts the live sender here, for the "Send now" button.
  const syncRef = useRef<() => Promise<void>>(async () => undefined);

  const waiting = state.orders.filter((order) => order.state === "waiting").length;

  useEffect(() => {
    prepareOffline().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const sync = async () => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        const result = await syncAll(browserStore, sendOne);
        setProblem(result.stopped ?? "");
      } finally {
        running.current = false;
        setBusy(false);
      }
    };
    syncRef.current = sync;
    void sync();
    const timer = setInterval(sync, 15_000);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
    };
  }, [waiting]);

  if (online && state.orders.length === 0 && state.recent.length === 0) return null;

  return (
    <section aria-label="Orders saved without internet" className="flex flex-col gap-2 rounded-xl border-2 border-[#b45309] bg-[#fff4e0] p-3 text-[#4a2a00] print:hidden">
      {!online ? (
        <p role="status" className="flex items-center gap-2 font-bold">
          <CloudOff aria-hidden="true" className="size-5 shrink-0" />
          No internet. Counter orders are saved on this device and sent when it is back.
        </p>
      ) : null}
      {state.orders.length ? (
        <>
          <p role="status" className="font-bold">
            {state.orders.length === 1 ? "1 order is" : `${state.orders.length} orders are`} saved on this device
            {online ? (busy ? " and being sent…" : ".") : "."}
          </p>
          {online && problem === "network" ? <p className="text-sm">The website cannot be reached yet. Trying again every few seconds.</p> : null}
          {problem === "signin" ? (
            <p className="text-sm font-semibold">
              Sign in again to send them. They stay safe on this device.{" "}
              <Link href="/admin/login" className="underline underline-offset-4">
                Sign in
              </Link>
            </p>
          ) : null}
          <ul className="divide-y divide-[#b45309]/30">
            {state.orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-bold tabular-nums">{order.number}</span>
                <span className="min-w-0 flex-1 text-sm">
                  {order.summary}
                  {order.billOnly ? " · bill only" : ""}
                  {order.state === "attention" ? (
                    <span className="flex items-start gap-1 font-semibold text-[#b3261e]">
                      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      Not taken: {order.message}
                    </span>
                  ) : null}
                </span>
                {order.state === "attention" ? (
                  <span className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => retryOrder(browserStore, order.id)}>
                      Try again
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (window.confirm(`Delete ${order.number}? It will not be sent.`)) removeOrder(browserStore, order.id);
                      }}
                    >
                      Delete
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {waiting && online && !busy ? (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => void syncRef.current()}>
              Send now
            </Button>
          ) : null}
        </>
      ) : null}
      {state.recent.length ? (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-[#14532d]">
          {state.recent.map((sent) => (
            <span key={sent.number} className="tabular-nums">
              {sent.number} is now order #{sent.orderNo}
            </span>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => clearRecent(browserStore)}>
            OK
          </Button>
        </div>
      ) : null}
    </section>
  );
}
