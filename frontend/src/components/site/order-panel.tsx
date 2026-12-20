"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import { store, useStore } from "@/lib/site/store";
import { OrderLines } from "./order-lines";

/** The order list, sliding in from the right, and the "added" message. */
export function OrderPanel() {
  const { open, notice } = useStore();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(store.dismissNotice, 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <div
        role="status"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center max-md:sr-only md:bottom-24"
      >
        {notice ? (
          <p
            key={notice.at}
            className="pointer-events-auto flex animate-in items-center gap-3 rounded-full bg-white py-1.5 pr-1.5 pl-4 text-sm font-semibold text-ink shadow-2xl fade-in slide-in-from-bottom-4"
          >
            {notice.text}
            <button
              type="button"
              className="min-h-10 rounded-full bg-ink px-4 text-white"
              onClick={() => store.setOpen(true)}
            >
              View
            </button>
          </p>
        ) : null}
      </div>
      <dialog
        ref={ref}
        aria-label="Your order list"
        onClose={() => store.setOpen(false)}
        // A click on the dimmed area closes it.
        onClick={(event) => event.target === event.currentTarget && store.setOpen(false)}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-cream p-0 text-ink backdrop:bg-black/60 open:animate-in open:slide-in-from-right"
      >
        <div className="flex min-h-full flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold uppercase">Your order</h2>
            <button
              type="button"
              aria-label="Close order list"
              className="grid size-11 place-items-center rounded-full border border-current/30"
              onClick={() => store.setOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <OrderLines />
        </div>
      </dialog>
    </>
  );
}
