"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

import { formatPaise } from "@/lib/money";
import { MAX_QTY, summarize } from "@/lib/site/cart";
import { store, useStore } from "@/lib/site/store";

const ROUND =
  "grid size-11 place-items-center rounded-full border border-current/30 hover:border-leaf disabled:opacity-40";

/** A way back to the order that was sent last. */
function TrackLast() {
  const { lastOrder } = useStore();
  if (!lastOrder) return null;
  return (
    <Link
      href={`/order/${lastOrder.token}`}
      prefetch={false}
      onClick={() => store.setOpen(false)}
      className="inline-flex min-h-11 items-center justify-center font-semibold underline underline-offset-4"
    >
      Track order #{lastOrder.orderNo}
    </Link>
  );
}

/**
 * The chosen dishes with their total. Used by the order panel, the table and
 * checkout, which has its own button and so asks for no checkout link.
 */
export function OrderLines({ checkout = true }: { checkout?: boolean }) {
  const { lines, catalog } = useStore();

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <p className="opacity-80">Your list is empty. Add a dish from the menu.</p>
        <TrackLast />
      </div>
    );
  }
  if (!catalog) {
    return (
      <p role="status" className="py-6 text-center">
        Loading your list…
      </p>
    );
  }
  const summary = summarize(lines, catalog);

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-current/15">
        {summary.lines.map((entry) => (
          <li key={entry.key} className="flex flex-col gap-2 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 font-semibold">
                {entry.name}
                {entry.detail ? (
                  <span className="block text-sm font-normal opacity-75">{entry.detail}</span>
                ) : null}
                {entry.problem ? (
                  <span className="block text-sm font-bold text-chili">
                    {entry.problem === "sold_out" ? "Sold out, not counted" : "Not counted"}
                  </span>
                ) : null}
              </p>
              <p className="shrink-0 font-bold tabular-nums">
                {entry.problem ? "–" : formatPaise(entry.totalPaise)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={ROUND}
                aria-label={`One less ${entry.name}`}
                onClick={() => store.setQty(entry.key, entry.line.qty - 1)}
              >
                <Minus aria-hidden="true" className="size-4" />
              </button>
              <span className="w-8 text-center font-bold tabular-nums">{entry.line.qty}</span>
              <button
                type="button"
                className={ROUND}
                aria-label={`One more ${entry.name}`}
                disabled={Boolean(entry.problem) || entry.line.qty >= MAX_QTY}
                onClick={() => store.setQty(entry.key, entry.line.qty + 1)}
              >
                <Plus aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                className={`${ROUND} ml-auto`}
                aria-label={`Remove ${entry.name}`}
                onClick={() => store.setQty(entry.key, 0)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between border-t-2 border-current/30 pt-3 text-lg font-bold">
        <span>Total</span>
        <span className="tabular-nums" data-testid="order-total">
          {formatPaise(summary.totalPaise)}
        </span>
      </p>
      <p className="text-sm opacity-75">
        {catalog.taxIncluded
          ? "Prices include taxes."
          : `GST at ${catalog.gstPercent}% is added to this total.`}
      </p>
      {checkout && summary.count > 0 ? (
        <Link
          href="/checkout"
          onClick={() => store.setOpen(false)}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-leaf font-bold text-ink uppercase hover:bg-gold"
        >
          Checkout
        </Link>
      ) : null}
      <button type="button" className="min-h-11 text-sm font-semibold underline underline-offset-4" onClick={store.clear}>
        Clear the list
      </button>
      {checkout ? <TrackLast /> : null}
    </div>
  );
}
