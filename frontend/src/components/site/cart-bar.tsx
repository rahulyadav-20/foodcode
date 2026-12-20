"use client";

import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { ArtIcon } from "@/components/admin/art-icon";
import { discountOffPaise } from "@/lib/discount";
import { formatPaise } from "@/lib/money";
import { summarize } from "@/lib/site/cart";
import { store, useStore } from "@/lib/site/store";

/** Keeps the order one tap away, however far down the page the visitor is. */
export function CartBar() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}

function Bar() {
  const pathname = usePathname();
  const { lines, catalog } = useStore();
  const summary = catalog ? summarize(lines, catalog) : null;
  // Checkout and tracking show the order themselves.
  if (!summary?.count || /^\/(checkout|order|t)(\/|$)/.test(pathname)) return null;

  const items = `${summary.count} ${summary.count === 1 ? "item" : "items"}`;
  const total = summary.totalPaise - discountOffPaise(summary.totalPaise, catalog!.discount);
  return (
    <>
      {/* Room at the foot of the page, so the bar never hides the last lines. */}
      <div aria-hidden="true" className="h-16 bg-ink md:h-20" />
      <div className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center md:bottom-4">
        <button
          type="button"
          onClick={() => store.setOpen(true)}
          aria-label={`View order: ${items}, ${formatPaise(total)}`}
          className="pointer-events-auto flex min-h-12 w-full md:min-h-14 max-w-md animate-in items-center gap-3 rounded-full bg-leaf pr-4 pl-5 font-bold text-ink shadow-2xl fade-in slide-in-from-bottom-4"
        >
          <ArtIcon art="bags" size={36} className="max-md:size-7" />
          <span key={summary.count} className="animate-in tabular-nums zoom-in-90">
            {items} · {formatPaise(total)}
          </span>
          <span className="ml-auto flex items-center uppercase">
            View order
            <ChevronRight aria-hidden="true" className="size-5" />
          </span>
        </button>
      </div>
    </>
  );
}
