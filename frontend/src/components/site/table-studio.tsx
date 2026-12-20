"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import { Component, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { useStore } from "@/lib/site/store";
import type { Catalog } from "@/lib/site/types";
import { AddDish } from "./add-dish";
import { ArtIcon } from "@/components/admin/art-icon";
import { DishPicture } from "./dish-picture";
import { matches } from "./menu-browser";
import { OrderLines } from "./order-lines";
import { MAX_PLATES, platesFor } from "./plates";
import { Table2D } from "./table-2d";
import { VegMark } from "./veg-mark";

const Table3D = dynamic(() => import("./table-3d"), {
  ssr: false,
  loading: () => (
    <p role="status" className="grid size-full place-items-center">
      Loading the 3D table…
    </p>
  ),
});

let capable: boolean | undefined;

/** False without WebGL, on weak devices and when the visitor is saving data. */
function canShow3D(): boolean {
  if (capable === undefined) {
    const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const weak =
      (device.deviceMemory ?? 8) <= 2 || (device.hardwareConcurrency ?? 8) <= 2 || device.connection?.saveData;
    const canvas = document.createElement("canvas");
    capable = !weak && Boolean(canvas.getContext("webgl2"));
  }
  return capable;
}

const never = () => () => {};

/** If the 3D view breaks, the flat table takes its place. */
class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const TAB =
  "min-h-11 rounded-full px-5 text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white disabled:opacity-40";

export function TableStudio({ catalog }: { catalog: Catalog }) {
  const { lines } = useStore();
  const supported = useSyncExternalStore(never, canShow3D, () => false);
  const reduced = useReducedMotion();
  const [choice, setChoice] = useState<"3d" | "flat" | null>(null);
  const [broken, setBroken] = useState(false);
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("");

  // Next.js keeps a page you leave, hidden. The 3D canvas loses its drawing
  // context then, so it gets a new one for the next visit.
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((count) => count + 1), []);

  const can3d = supported && !broken;
  const view = can3d ? (choice ?? "3d") : "flat";
  const all = platesFor(lines, catalog);
  const plates = all.slice(0, MAX_PLATES);
  const flat = <Table2D plates={plates} className="size-full" />;
  const label = plates.length
    ? `A table for four in 3D with ${plates.map((plate) => plate.name).join(", ")}`
    : "An empty table for four in 3D";

  const dishes = catalog.categories
    .filter((category) => !section || category.id === section)
    .flatMap((category) => category.dishes)
    .filter((dish) => matches(dish, query, "all"));

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,3.6fr)_minmax(0,6fr)_minmax(0,3.2fr)] lg:items-start">
      {/* On a phone the table holds its place only while these two are on screen. */}
      <div className="flex flex-col gap-4 lg:contents">
      <section aria-label="Choose your dishes" className="order-2 rounded-3xl bg-white p-4 lg:order-1">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
          <ArtIcon art="dividers" size={40} />
          Choose your dishes
        </h2>
        <div className="my-3 flex flex-col gap-2">
          <input
            type="search"
            aria-label="Search dishes"
            placeholder="Search dishes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 w-full rounded-full border border-ink/25 px-4"
          />
          <select
            aria-label="Menu section"
            value={section}
            onChange={(event) => setSection(event.target.value)}
            className="h-11 w-full rounded-full border border-ink/25 bg-white px-4"
          >
            <option value="">All sections</option>
            {catalog.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <ul className="relative divide-y divide-ink/10 pr-1 lg:max-h-[34rem] lg:overflow-y-auto">
          {dishes.map((dish) => (
            <li key={dish.id} className="flex gap-3 py-3 max-lg:[&_button]:scroll-mt-[22rem] max-lg:[&_button]:scroll-mb-36">
              <DishPicture photo={dish.photo} art={dish.art} size={64} className="size-14 shrink-0" />
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="flex items-start gap-2 text-sm font-semibold">
                  <VegMark diet={dish.diet} className="mt-0.5" />
                  {dish.name}
                </p>
                <AddDish dish={dish} />
              </div>
            </li>
          ))}
          {dishes.length === 0 ? <li className="py-6 text-center">No dishes match.</li> : null}
        </ul>
      </section>

      <section
        aria-label="Your table"
        className="order-1 rounded-3xl bg-white p-4 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:p-2 max-lg:[@media(min-height:600px)]:sticky max-lg:[@media(min-height:600px)]:top-[66px] max-lg:[@media(min-height:600px)]:z-20 max-lg:[@media(min-height:600px)]:shadow-xl lg:order-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 max-lg:col-start-2 max-lg:row-start-2 max-lg:mt-1">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase max-lg:sr-only">
          <ArtIcon art="chair" size={40} />
          Your table
        </h2>
          <div role="group" aria-label="Table view" className="flex rounded-full bg-cream p-1">
            <button type="button" className={TAB} aria-pressed={view === "3d"} disabled={!can3d} onClick={() => setChoice("3d")}>
              3D
            </button>
            <button type="button" className={TAB} aria-pressed={view === "flat"} onClick={() => setChoice("flat")}>
              Flat
            </button>
          </div>
        </div>
        <div className={`h-[26vh] w-full overflow-hidden rounded-2xl max-lg:col-span-2 max-lg:row-start-1 lg:mt-3 lg:aspect-square lg:h-auto ${view === "3d" ? "bg-[#1a110b] text-white" : "bg-[radial-gradient(circle_at_50%_40%,#fff,#e9e6d8)]"}`}>
          {view === "3d" ? (
            <Fallback key={visit} fallback={flat}>
              <Table3D plates={plates} spinning={!reduced && !paused} animate={!reduced} label={label} onFail={() => setBroken(true)} />
            </Fallback>
          ) : (
            flat
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm max-lg:col-start-1 max-lg:row-start-2 max-lg:mt-1 max-lg:px-1 lg:mt-2">
          <p>
            {plates.length === 0
              ? "Add a dish to put it on the table."
              : `${all.length} ${all.length === 1 ? "plate" : "plates"}${all.length > MAX_PLATES ? `, showing ${MAX_PLATES}` : ""}`}
          </p>
          {view === "3d" && !reduced ? (
            <button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => setPaused(!paused)}>
              {paused ? "Turn the table" : "Stop turning"}
            </button>
          ) : null}
        </div>
      </section>

      </div>

      <section aria-label="Your order" className="order-3 rounded-3xl bg-white p-4">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
          <ArtIcon art="receipt" size={40} />
          Your order
        </h2>
        <OrderLines />
      </section>
    </div>
  );
}
