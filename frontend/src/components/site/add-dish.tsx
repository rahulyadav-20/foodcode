"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";

import { formatPaise } from "@/lib/money";
import { lineKey } from "@/lib/site/cart";
import { store, useStore } from "@/lib/site/store";
import type { Dish } from "@/lib/site/types";
import { cn } from "@/lib/utils";

const BUTTON =
  "inline-flex min-h-11 items-center gap-1 rounded-full border border-current/40 px-2.5 text-sm font-bold whitespace-nowrap tabular-nums transition hover:border-leaf hover:bg-leaf hover:text-ink sm:gap-1.5 sm:px-3.5";

/** One tap per size. A sold-out dish cannot be added. */
export function AddDish({ dish, className }: { dish: Dish; className?: string }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const { lines } = useStore();
  const id = useId();

  if (dish.soldOut) {
    return (
      <div className={cn("flex", className)}>
        <button
          type="button"
          disabled
          className="inline-flex min-h-11 cursor-not-allowed items-center rounded-full border border-current/25 px-3.5 text-sm font-bold opacity-70"
        >
          Sold out
          <span className="sr-only">: {dish.name} cannot be added</span>
        </button>
      </div>
    );
  }

  const extra = dish.addons
    .filter((addon) => chosen.includes(addon.id))
    .reduce((sum, addon) => sum + addon.pricePaise, 0);
  const choices = [
    ...dish.sizes.map((size) => ({ sizeId: size.id, label: size.name, price: size.pricePaise })),
    { sizeId: null, label: dish.sizes.length ? "Full" : "Add", price: dish.pricePaise },
  ];

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {dish.addons.length > 0 ? (
        <fieldset className="flex flex-wrap gap-x-4">
          <legend className="sr-only">Extras for {dish.name}</legend>
          {dish.addons.map((addon) => (
            <label key={addon.id} htmlFor={`${id}-${addon.id}`} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                id={`${id}-${addon.id}`}
                type="checkbox"
                className="size-5 accent-leaf"
                checked={chosen.includes(addon.id)}
                onChange={(event) =>
                  setChosen((list) =>
                    event.target.checked ? [...list, addon.id] : list.filter((x) => x !== addon.id),
                  )
                }
              />
              {addon.name} +{formatPaise(addon.pricePaise)}
            </label>
          ))}
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {choices.map((choice) => {
          const price = formatPaise(choice.price + extra);
          const item = { type: "dish" as const, id: dish.id, sizeId: choice.sizeId, addonIds: chosen };
          const added = lines.find((line) => lineKey(line) === lineKey(item))?.qty ?? 0;
          return (
            <button
              key={choice.sizeId ?? "full"}
              type="button"
              className={cn(BUTTON, "relative", added > 0 && "border-leaf")}
              aria-label={`${choice.label} ${price}: ${dish.name}${added ? `, ${added} in your order` : ""}`}
              onClick={() => store.add(item, dish.sizes.length ? `${dish.name} (${choice.label})` : dish.name)}
            >
              {choice.label} {price}
              <Plus aria-hidden="true" className="size-3.5 sm:size-4" />
              {added > 0 ? (
                <span
                  key={added}
                  aria-hidden="true"
                  className="absolute -top-2 -right-1 grid h-5 min-w-5 animate-in place-items-center rounded-full bg-gold px-1 text-xs text-ink zoom-in-50"
                >
                  {added}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
