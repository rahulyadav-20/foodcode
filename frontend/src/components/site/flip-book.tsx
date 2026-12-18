"use client";

import { AnimatePresence, m } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";

import { formatPaise } from "@/lib/money";
import type { Category } from "@/lib/site/types";
import { cn } from "@/lib/utils";

const WIDE = "(min-width: 768px)";

function subscribe(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

const BUTTON =
  "flex min-h-11 items-center gap-1 rounded-full border border-white/30 px-4 text-sm font-bold disabled:opacity-35";

/** The menu as a book: two pages on wide screens, one on a phone. */
export function FlipBook({ pages }: { pages: Category[] }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  const per = wide ? 2 : 1;
  const [first, setFirst] = useState(0);
  const [direction, setDirection] = useState(1);
  const swipeFrom = useRef<number | null>(null);

  const spreads = Math.ceil(pages.length / per);
  const spread = Math.min(Math.floor(first / per), spreads - 1);
  const visible = pages.slice(spread * per, spread * per + per);

  const turn = (by: number) => {
    const next = spread + by;
    if (next < 0 || next >= spreads) return;
    setDirection(by);
    setFirst(next * per);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        role="region"
        aria-label="Menu book. Use the left and right arrow keys to turn pages."
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") turn(1);
          if (event.key === "ArrowLeft") turn(-1);
        }}
        onPointerDown={(event) => (swipeFrom.current = event.clientX)}
        onPointerUp={(event) => {
          const from = swipeFrom.current;
          swipeFrom.current = null;
          if (from !== null && Math.abs(event.clientX - from) > 50) turn(event.clientX < from ? 1 : -1);
        }}
        className="w-full max-w-4xl touch-pan-y rounded-3xl bg-[#3f6b12] p-2 shadow-2xl [perspective:1800px] sm:p-4"
      >
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={`${per}-${spread}`}
            initial={{ rotateY: direction * 70, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: direction * -70, opacity: 0 }}
            transition={{ duration: 0.28, ease: "easeInOut" }}
            className="grid min-h-[30rem] gap-0.5 md:grid-cols-2"
          >
            {visible.map((page) => (
              <div key={page.id} className="rounded-2xl bg-cream p-4 text-ink sm:p-6">
                <h2
                  className={cn(
                    "mb-3 text-center font-display text-2xl font-bold uppercase",
                    page.veg ? "text-[#3f6b12]" : "text-[#b3261e]",
                  )}
                >
                  {page.name}
                </h2>
                <ul className="flex flex-col gap-2">
                  {page.dishes.map((dish) => (
                    <li key={dish.id} className="flex items-baseline gap-2 text-sm">
                      <span className={cn("min-w-0 font-semibold", dish.soldOut && "line-through")}>{dish.name}</span>
                      <span aria-hidden="true" className="min-w-4 flex-1 border-b border-dotted border-ink/40" />
                      <span className="shrink-0 tabular-nums">
                        {dish.soldOut
                          ? "Sold out"
                          : [...dish.sizes.map((size) => size.pricePaise), dish.pricePaise].map(formatPaise).join(" / ")}
                      </span>
                    </li>
                  ))}
                </ul>
                {page.dishes.some((dish) => dish.sizes.length) ? (
                  <p className="mt-3 text-center text-xs opacity-70">Prices: Half / Full</p>
                ) : null}
              </div>
            ))}
          </m.div>
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-4">
        <button type="button" className={BUTTON} disabled={spread === 0} onClick={() => turn(-1)}>
          <ChevronLeft aria-hidden="true" className="size-4" /> Back
        </button>
        <p role="status" className="text-sm font-bold tabular-nums">
          {spread + 1} of {spreads}
        </p>
        <button type="button" className={BUTTON} disabled={spread === spreads - 1} onClick={() => turn(1)}>
          Next <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
