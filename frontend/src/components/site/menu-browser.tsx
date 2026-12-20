"use client";

import { BookOpen, List, Search } from "lucide-react";
import { useEffect, useState } from "react";

import type { Category, Dish } from "@/lib/site/types";
import { cn } from "@/lib/utils";
import { AddDish } from "./add-dish";
import { DishPicture } from "./dish-picture";
import { FlipBook } from "./flip-book";
import { SectionNav } from "./section-nav";
import { VegMark } from "./veg-mark";

const CHIP =
  "min-h-11 shrink-0 rounded-full border border-white/25 px-4 text-sm font-bold whitespace-nowrap aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-ink";

const VIEW = "flex items-center justify-center gap-2 max-sm:w-11 max-sm:px-0";

type Diet = "all" | "veg" | "non_veg";

export function matches(dish: Dish, query: string, diet: Diet) {
  return (diet === "all" || dish.diet === diet) && dish.name.toLowerCase().includes(query.trim().toLowerCase());
}

/** The menu with search and filters. The flip book is an extra way to read it. */
export function MenuBrowser({ categories }: { categories: Category[] }) {
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState<Diet>("all");
  const [view, setView] = useState<"list" | "book">("list");

  // A link such as /menu#veg-rice arrives before the menu is on the page.
  useEffect(() => {
    const slug = window.location.hash.slice(1);
    if (slug) document.getElementById(slug)?.scrollIntoView();
  }, []);

  const shown = categories
    .map((category) => ({
      ...category,
      dishes: category.dishes.filter((dish) => matches(dish, query, diet)),
    }))
    .filter((category) => category.dishes.length > 0);
  const total = shown.reduce((sum, category) => sum + category.dishes.length, 0);

  return (
    <div className="flex flex-col gap-3 sm:gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search dishes</span>
          <Search aria-hidden="true" className="absolute top-1/2 left-4 size-4 -translate-y-1/2 opacity-70" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search dishes"
            className="h-12 w-full rounded-full border border-white/25 bg-white/5 pr-4 pl-11 text-base placeholder:text-white/60"
          />
        </label>
        <div role="group" aria-label="Veg or non-veg" className="flex gap-2">
          {(
            [
              ["all", "All"],
              ["veg", "Veg"],
              ["non_veg", "Non-veg"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" className={CHIP} aria-pressed={diet === value} onClick={() => setDiet(value)}>
              {label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="How to show the menu" className="flex gap-2 max-sm:ml-auto">
          {/* Pictures alone on a phone, so these share the line with Veg and Non-veg. */}
          <button type="button" title="List" className={cn(CHIP, VIEW)} aria-pressed={view === "list"} onClick={() => setView("list")}>
            <List aria-hidden="true" className="size-4" /> <span className="max-sm:sr-only">List</span>
          </button>
          <button type="button" title="Flip book" className={cn(CHIP, VIEW)} aria-pressed={view === "book"} onClick={() => setView("book")}>
            <BookOpen aria-hidden="true" className="size-4" /> <span className="max-sm:sr-only">Flip book</span>
          </button>
        </div>
      </div>

      {view === "list" && shown.length > 1 ? <SectionNav sections={shown} /> : null}

      {/* On a phone the count is said only once something narrows the list. */}
      <p role="status" className={cn("text-sm text-white/70", !query && diet === "all" && "max-sm:sr-only")}>
        {total} {total === 1 ? "dish" : "dishes"}
      </p>

      {total === 0 ? (
        <div className="py-12 text-center">
          <p className="mb-4">No dishes match your search.</p>
          <button
            type="button"
            className={CHIP}
            onClick={() => {
              setQuery("");
              setDiet("all");
            }}
          >
            Show everything
          </button>
        </div>
      ) : view === "book" ? (
        <FlipBook pages={shown} />
      ) : (
        shown.map((category) => (
          <section key={category.id} id={category.slug} aria-label={category.name} className="scroll-mt-36 sm:scroll-mt-40">
            <h2
              className={cn(
                "mb-3 border-b-2 pb-2 font-display text-3xl font-bold uppercase",
                category.veg ? "border-leaf/50 text-leaf" : "border-chili/60 text-[#ff7a66]",
              )}
            >
              {category.name}
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {category.dishes.map((dish) => (
                <li key={dish.id}>
                  <article
                    aria-label={dish.name}
                    className="group flex h-full gap-3 rounded-3xl border border-white/10 bg-linear-to-br from-white/[0.09] to-white/[0.02] p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] transition hover:-translate-y-0.5 hover:border-leaf/60 sm:gap-4"
                  >
                    <DishPicture photo={dish.photo} art={dish.art} size={128} className="size-20 shrink-0 self-start transition duration-500 group-hover:rotate-12 sm:size-28" />
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <h3 className="flex items-start gap-2 font-semibold">
                        <VegMark diet={dish.diet} className="mt-1" />
                        <span>{dish.name}</span>
                      </h3>
                      {dish.description ? <p className="text-sm text-white/75">{dish.description}</p> : null}
                      {dish.tag ? (
                        <p className="self-start rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-ink">{dish.tag}</p>
                      ) : null}
                      <AddDish dish={dish} className="mt-auto" />
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
