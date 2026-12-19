"use client";

import { ChevronLeft, ChevronRight, List } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";

import { formatPaise } from "@/lib/money";
import { bookFaces, sheetsTurned, type Face } from "@/lib/site/book";
import { store } from "@/lib/site/store";
import type { Category } from "@/lib/site/types";
import { cn } from "@/lib/utils";
import { AddDish } from "./add-dish";
import { DishPicture } from "./dish-picture";
import { VegMark } from "./veg-mark";

const WIDE = "(min-width: 768px)";

function subscribe(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

const CONTROL =
  "flex min-h-12 items-center gap-1.5 rounded-full border border-current/35 px-4 text-sm font-bold transition hover:border-leaf hover:bg-leaf hover:text-ink disabled:pointer-events-none disabled:opacity-35";
const COVER = "book-cover flex h-full flex-col items-center justify-center gap-5 p-8 text-center text-white";
const COVER_BUTTON = "inline-flex min-h-12 items-center rounded-full bg-gold px-6 font-bold text-ink uppercase hover:bg-leaf";

const cheapest = (category: Category) =>
  Math.min(...category.dishes.flatMap((dish) => [dish.pricePaise, ...dish.sizes.map((size) => size.pricePaise)]));

function Title({ veg = true, children }: { veg?: boolean; children: ReactNode }) {
  return (
    <h3 className={cn("text-center font-display text-3xl leading-tight font-bold uppercase", veg ? "text-[#3f6b12]" : "text-[#b3261e]")}>
      {children}
    </h3>
  );
}

/** A paper page, with its number and a corner that turns it. */
function Paper({ page, turn, children }: { page: number; turn: (by: number) => void; children: ReactNode }) {
  const left = page % 2 === 1;
  return (
    <div className={cn("book-paper flex h-full flex-col text-ink", left ? "book-paper-left" : "book-paper-right")}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-auto px-3 pt-4 min-[360px]:px-4 sm:pt-6 lg:px-7">{children}</div>
      <p className="flex h-11 shrink-0 items-center justify-center text-sm font-bold tabular-nums opacity-60">{page}</p>
      {/* On a phone every page turns the same way, so both corners go forward there. */}
      <button
        type="button"
        aria-label={left ? "Turn the left corner" : "Turn the right corner"}
        onClick={() => turn(left && window.matchMedia(WIDE).matches ? -1 : 1)}
        className={cn("book-corner absolute right-0 bottom-0 size-12", left && "md:right-auto md:left-0 md:-scale-x-100")}
      />
    </div>
  );
}

function FaceContent({ face, page, turn, goTo }: { face: Face; page: number; turn: (by: number) => void; goTo: (page: number) => void }) {
  if (face.kind === "cover") {
    return (
      <button type="button" aria-label="Open the menu book" onClick={() => turn(1)} className={cn(COVER, "w-full")}>
        <span className="text-xs font-bold tracking-[0.35em] text-gold uppercase">Code it. Crave it.</span>
        <span className="font-display text-6xl leading-none font-bold sm:text-7xl">
          FOOD <span className="block text-leaf">CODE</span>
        </span>
        <span aria-hidden="true" className="h-px w-32 bg-gold" />
        <span className="font-display text-3xl font-bold tracking-[0.25em] uppercase">Menu</span>
        <span className="mt-6 rounded-full border border-gold px-5 py-2 text-sm font-bold text-gold">Tap to open</span>
      </button>
    );
  }
  if (face.kind === "back") {
    return (
      <div className={COVER}>
        <p className="font-display text-4xl leading-tight font-bold uppercase">
          Bring your <span className="text-leaf">hunger.</span>
        </p>
        <Link href="/book" className={COVER_BUTTON}>
          Book a table
        </Link>
        <button type="button" onClick={() => goTo(0)} className="min-h-11 px-3 font-bold underline">
          Close the book
        </button>
      </div>
    );
  }
  if (face.kind === "ready") {
    return (
      <Paper page={page} turn={turn}>
        <div className="flex min-h-96 flex-col items-center justify-center gap-4 text-center">
          <Title>Ready to eat?</Title>
          <p className="max-w-60 font-semibold">Everything you added is in your order.</p>
          <button type="button" onClick={() => store.setOpen(true)} className={COVER_BUTTON}>
            See my order
          </button>
        </div>
      </Paper>
    );
  }
  if (face.kind === "contents") {
    return (
      <Paper page={page} turn={turn}>
        <Title>What’s inside</Title>
        <ul className="mt-3">
          {face.entries.map(({ category, page: at }) => (
            <li key={category.id} className="border-b border-ink/10 last:border-0">
              <button
                type="button"
                aria-label={`Open ${category.name}, page ${at}`}
                onClick={() => goTo(at)}
                className="flex min-h-13 w-full items-center gap-3 rounded-lg text-left hover:bg-leaf/20"
              >
                <DishPicture photo={category.dishes[0].photo} art={category.dishes[0].art} size={80} className="size-10 shrink-0" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-bold">{category.name}</span>
                  <span className="text-sm opacity-75">from {formatPaise(cheapest(category))}</span>
                </span>
                <span className="font-display text-xl font-bold tabular-nums">{at}</span>
              </button>
            </li>
          ))}
        </ul>
      </Paper>
    );
  }

  const { category, dishes, part, parts } = face;
  return (
    <Paper page={page} turn={turn}>
      <Title veg={category.veg}>
        {category.name}
        {parts > 1 ? <span className="ml-2 align-middle font-sans text-sm normal-case opacity-70">{`${part}/${parts}`}</span> : null}
      </Title>
      <ul className="mt-2">
        {dishes.map((dish) => (
          <li key={dish.id} className="flex items-center gap-2 border-b border-dashed border-ink/20 py-2 last:border-0 min-[360px]:gap-3 sm:py-3">
            <DishPicture photo={dish.photo} art={dish.art} size={144} className="size-10 shrink-0 min-[360px]:size-12 lg:size-18" />
            <div className="min-w-0 flex-1">
              <p className="mb-1 flex items-center gap-1.5 leading-tight font-bold">
                <VegMark diet={dish.diet} />
                <span className={cn("min-w-0", dish.soldOut && "line-through")}>{dish.name}</span>
                {dish.tag ? <span className="ml-auto rounded-full bg-gold px-2 text-xs">{dish.tag}</span> : null}
              </p>
              <AddDish dish={dish} />
            </div>
          </li>
        ))}
      </ul>
      {/* A short section would leave half the page empty. */}
      {dishes.length <= 3 ? (
        <DishPicture photo={dishes[0].photo} art={dishes[0].art} size={240} className="mx-auto mt-3 w-36 sm:mt-2 sm:w-48" />
      ) : null}
    </Paper>
  );
}

/**
 * The menu as a book with real pages: two side by side on a wide screen, one on
 * a phone. Pages turn by dragging, by their corner, with the buttons or keys.
 */
export function FlipBook({ pages }: { pages: Category[] }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  const faces = useMemo(() => bookFaces(pages), [pages]);
  // The page being read, and the one before it, so a jump can fan the pages over.
  const [at, setAt] = useState({ face: 0, from: 0 });
  const [drag, setDrag] = useState<{ sheet: number; angle: number } | null>(null);
  const start = useRef<{ x: number; width: number } | null>(null);
  const dragged = useRef(false);
  const region = useRef<HTMLDivElement>(null);

  const last = faces.length - 1;
  const face = Math.min(at.face, last);
  const turned = sheetsTurned(face, wide);
  const before = sheetsTurned(Math.min(at.from, last), wide);
  const sheets = wide ? faces.length / 2 : faces.length;
  const maxTurned = wide ? sheets : last;

  // Written with updaters only, so the pages below are not drawn again on each turn.
  const actions = useMemo(() => {
    const goTo = (target: number) =>
      setAt((now) => ({ face: Math.max(0, Math.min(target, last)), from: Math.min(now.face, last) }));
    const turn = (by: number) =>
      setAt((now) => {
        const current = Math.min(now.face, last);
        const next = sheetsTurned(current, wide) + by;
        if (next < 0 || next > (wide ? faces.length / 2 : last)) return now;
        return { face: wide ? Math.max(0, Math.min(next * 2 - 1, last)) : next, from: current };
      });
    return { goTo, turn };
  }, [wide, last, faces.length]);
  const { goTo, turn } = actions;

  const contents = useMemo(
    () => faces.map((entry, i) => <FaceContent key={i} face={entry} page={i} turn={actions.turn} goTo={actions.goTo} />),
    [faces, actions],
  );

  // What was pressed may now be on a hidden page. The book keeps the keyboard.
  useEffect(() => {
    const active = document.activeElement;
    if (active?.closest("[inert]") && region.current?.contains(active)) region.current.focus({ preventScroll: true });
  }, [turned]);

  const showing = wide ? [turned * 2 - 1, turned * 2] : [turned];
  const side = (i: number, back: boolean) => {
    const hidden = !showing.includes(i);
    return (
      <div inert={hidden} aria-hidden={hidden} className={cn("book-face", back && "book-face-back")}>
        {contents[i]}
      </div>
    );
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    // The button was let go outside the book, so nothing is held any more.
    if (event.buttons === 0) {
      start.current = null;
      return setDrag(null);
    }
    const moved = event.clientX - start.current.x;
    if (!dragged.current) {
      if (Math.abs(moved) < 10) return;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const forward = moved < 0;
    const sheet = forward ? turned : turned - 1;
    if (sheet < 0 || (forward && turned >= maxTurned)) return setDrag(null);
    // The page's edge stays under the finger.
    const part = Math.min(1, Math.abs(moved) / (start.current.width * (wide ? 1 : 2)));
    const swing = (Math.acos(1 - 2 * part) * 180) / Math.PI;
    setDrag({ sheet, angle: forward ? -swing : swing - 180 });
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    setDrag(null);
    if (!from || !dragged.current || event.type === "pointercancel") return;
    const moved = event.clientX - from.x;
    if (Math.abs(moved) > 45) turn(moved < 0 ? 1 : -1);
  };

  const where =
    face === 0
      ? "Cover"
      : turned === maxTurned
        ? "Back cover"
        : wide
          ? `Pages ${turned * 2 - 1}–${turned * 2} of ${last - 1}`
          : `Page ${turned} of ${last - 1}`;
  // A closed book lies in the middle; an open one has its spine there.
  const shift = !wide ? 0 : turned === 0 ? -25 : turned === sheets ? 25 : 0;

  return (
    <div className="flex flex-col items-center gap-5">
      <div
        ref={region}
        role="region"
        aria-label="Menu book. Use the left and right arrow keys to turn pages."
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") turn(1);
          if (event.key === "ArrowLeft") turn(-1);
        }}
        onPointerDown={(event) => {
          dragged.current = false;
          if (event.button === 0) start.current = { x: event.clientX, width: event.currentTarget.clientWidth };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onClickCapture={(event) => {
          // Letting go after a drag is not a tap on the dish under the finger.
          if (!dragged.current) return;
          dragged.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        className="book-stage w-full max-w-[22rem] touch-pan-y select-none md:max-w-4xl"
      >
        <div className="book h-[36rem] sm:h-[39rem]" style={{ transform: `translateX(${shift}%)` }}>
          {turned > (wide ? 1 : sheets) ? <div aria-hidden="true" className="book-edge book-edge-left" /> : null}
          {turned < sheets - 1 ? <div aria-hidden="true" className="book-edge book-edge-right" /> : null}
          {Array.from({ length: sheets }, (_, i) => {
            const over = i < turned;
            const held = drag?.sheet === i;
            const order = before < turned ? i - before : before - 1 - i;
            const jumping = i >= Math.min(before, turned) && i < Math.max(before, turned);
            const depth = over ? i - turned + 1 : turned - i;
            return (
              <div
                key={`${wide}-${i}`}
                className="book-sheet"
                style={
                  {
                    "--wait": `${jumping ? order * 80 : 0}ms`,
                    transform: `translateZ(${depth}px) rotateY(${held ? drag.angle : over ? -180 : 0}deg)`,
                    ...(held ? { transition: "none" } : {}),
                    // On a phone a turned page has gone off the screen.
                    ...(!wide && over && !held ? { visibility: "hidden" } : {}),
                  } as CSSProperties
                }
              >
                {side(wide ? i * 2 : i, false)}
                {wide ? side(i * 2 + 1, true) : <div aria-hidden="true" className="book-face book-face-back book-paper" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        <button type="button" className={CONTROL} disabled={turned === 0} onClick={() => turn(-1)}>
          <ChevronLeft aria-hidden="true" className="size-4" /> Back
        </button>
        <button type="button" className={CONTROL} disabled={face === 1 || (wide && turned === 1)} onClick={() => goTo(1)}>
          <List aria-hidden="true" className="size-4" /> Contents
        </button>
        <button type="button" className={CONTROL} disabled={turned === maxTurned} onClick={() => turn(1)}>
          Next <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p role="status" className="-mt-2 text-sm font-bold tabular-nums">
        {where}
      </p>
    </div>
  );
}
