"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import turntable from "@/assets/scenes/turntable.webp";
import type { Dish } from "@/lib/site/types";
import { cn } from "@/lib/utils";
import { AddDish } from "./add-dish";
import { DishPicture } from "./dish-picture";
import { VegMark } from "./veg-mark";

export type HeroDish = Dish & { category: string };

const ARROW =
  "grid size-12 place-items-center rounded-full border border-white/35 transition hover:border-leaf hover:bg-leaf hover:text-ink";

/** Rounded so the server and the browser write exactly the same styles. */
const round = (value: number) => Math.round(value * 1000) / 1000;

/** A table seen from above that turns to bring each dish to the front. */
export function HeroTable({ dishes }: { dishes: HeroDish[] }) {
  // Counts turns rather than wrapping round, so the table never spins backwards.
  const [turn, setTurn] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const reduced = useReducedMotion();

  const count = dishes.length;
  const index = ((turn % count) + count) % count;
  const dish = dishes[index];
  const step = 360 / count;

  useEffect(() => {
    if (paused || held || reduced || count < 2) return;
    const timer = setTimeout(() => setTurn((value) => value + 1), 4000);
    return () => clearTimeout(timer);
  }, [turn, paused, held, reduced, count]);

  // The pause button also stops the other moving things on the page.
  useEffect(() => {
    if (!paused) return;
    document.documentElement.dataset.motion = "paused";
    return () => {
      delete document.documentElement.dataset.motion;
    };
  }, [paused]);

  const show = (target: number) => {
    let delta = (target - index + count) % count;
    if (delta > count / 2) delta -= count;
    setTurn(turn + delta);
  };

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-12">
      <div
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className="flex min-h-[21rem] flex-col items-start gap-4"
      >
        <h1 className="text-xs font-bold tracking-[0.3em] text-leaf uppercase sm:text-sm">
          FOOD CODE · Code it. Crave it.
        </h1>
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={dish.id}
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col items-start gap-4"
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <VegMark diet={dish.diet} />
              {dish.category}
            </p>
            <h2 className="font-display text-5xl leading-[0.95] font-bold uppercase sm:text-7xl">
              {dish.name}
            </h2>
            {dish.description ? <p className="max-w-md text-white/80">{dish.description}</p> : null}
            <AddDish dish={dish} />
          </m.div>
        </AnimatePresence>
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
          <button type="button" className={ARROW} aria-label="Previous dish" onClick={() => setTurn(turn - 1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <button type="button" className={ARROW} aria-label="Next dish" onClick={() => setTurn(turn + 1)}>
            <ChevronRight aria-hidden="true" />
          </button>
          <button
            type="button"
            className={ARROW}
            aria-label={paused ? "Play animation" : "Pause animation"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          </button>
          <p className="ml-1 text-sm font-bold tracking-[0.2em] tabular-nums">
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </p>
          <Link
            href="/menu"
            className="inline-flex min-h-14 basis-full items-center justify-center rounded-full bg-gold px-8 text-lg font-bold text-ink uppercase hover:bg-leaf sm:ml-2 sm:basis-auto"
          >
            Order now
          </Link>
        </div>
      </div>

      <div className="relative mx-auto aspect-square w-full max-w-[34rem]">
        <div aria-hidden="true" className="absolute inset-[1%] rounded-full shadow-[0_40px_90px_-20px_rgba(0,0,0,0.9)]">
          <Image src={turntable} alt="" sizes="(min-width: 640px) 34rem, 100vw" loading="eager" className="size-full" />
        </div>
        <svg aria-hidden="true" viewBox="0 0 100 100" className="spin-slow absolute inset-0">
          <defs>
            <path id="hero-ring" d="M50 50 m-16 0 a16 16 0 1 1 32 0 a16 16 0 1 1 -32 0" />
          </defs>
          <text className="fill-gold/80 font-display text-[3.2px] font-bold tracking-[0.2em] uppercase">
            <textPath href="#hero-ring" textLength="99">
              Food Code · Code it · Crave it · Food Code ·
            </textPath>
          </text>
        </svg>
        <div className="absolute top-1/2 left-1/2 grid size-[22%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-center shadow-[0_8px_24px_rgb(0_0_0/0.6)] ring-2 ring-gold/70 font-display text-sm leading-tight font-bold sm:text-lg">
          <span>
            FOOD
            <br />
            <span className="text-leaf">CODE</span>
          </span>
        </div>
        <m.div
          className="absolute inset-0"
          initial={false}
          animate={{ rotate: -turn * step }}
          transition={{ type: "spring", stiffness: 55, damping: 15 }}
        >
          {dishes.map((entry, i) => {
            const angle = ((i * step - 90) * Math.PI) / 180;
            return (
              <div
                key={entry.id}
                className="absolute size-[25%] -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${round(50 + Math.cos(angle) * 33.5)}%`,
                  top: `${round(50 + Math.sin(angle) * 33.5)}%`,
                }}
              >
                <m.button
                  type="button"
                  aria-label={`Show ${entry.name}`}
                  aria-current={i === index}
                  onClick={() => show(i)}
                  initial={false}
                  animate={{ rotate: turn * step, scale: i === index ? 1.18 : 0.92 }}
                  transition={{ type: "spring", stiffness: 55, damping: 15 }}
                  className={cn(
                    "size-full rounded-full",
                    i === index && "shadow-[0_0_0_6px_var(--color-leaf),0_0_45px_12px_var(--color-leaf)]",
                  )}
                >
                  <DishPicture photo={entry.photo} art={entry.art} size={180} className="size-full" />
                </m.button>
              </div>
            );
          })}
        </m.div>
      </div>
    </div>
  );
}
