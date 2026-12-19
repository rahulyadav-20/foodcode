import { findDish, summarize, type CartLine, type PricedLine } from "@/lib/site/cart";
import type { Catalog, Dish } from "@/lib/site/types";

/** One plate on the table. */
export type Plate = {
  key: string;
  name: string;
  art: Dish["art"];
  photo: string | null;
  small: boolean;
};

export const MAX_PLATES = 12;

/** The table's half width. Plate places and sizes are in the same units. */
export const TABLE_HALF = 2.4;

/** One before each guest, then the corners, then the middle. */
const NINE: [number, number][] = [
  [0, 1.45], [0, -1.45], [1.45, 0], [-1.45, 0],
  [-1.45, 1.45], [1.45, -1.45], [1.45, 1.45], [-1.45, -1.45],
  [0, 0],
];
const TWELVE: [number, number][] = [1.45, 0, -1.45].flatMap((z) =>
  [-1.68, -0.56, 0.56, 1.68].map((x): [number, number] => [x, z]),
);

/** Where this many plates go, and how wide a full one is, so that none overlap. */
export function setPlaces(count: number): { places: [number, number][]; radius: number } {
  return count <= NINE.length ? { places: NINE, radius: 0.63 } : { places: TWELVE, radius: 0.53 };
}

/** A half plate beside a full one. */
export const SMALL_PLATE = 0.82;

/** One plate for every dish on the order; a feast puts out each of its dishes. */
export function platesFor(lines: CartLine[], catalog: Catalog): Plate[] {
  const plate = (dish: Dish, key: string, small: boolean): Plate => ({
    key,
    name: dish.name,
    art: dish.art,
    photo: dish.photo,
    small,
  });
  return summarize(lines, catalog).lines.flatMap((entry: PricedLine) => {
    if (entry.problem) return [];
    if (entry.dish) {
      const dish = entry.dish;
      return Array.from({ length: entry.line.qty }, (_, i) =>
        plate(dish, `${entry.key}#${i}`, entry.detail.startsWith("Half")),
      );
    }
    return Array.from({ length: entry.line.qty }, (_, round) =>
      (entry.feast?.items ?? []).flatMap((item) => {
        const dish = findDish(catalog, item.dishId);
        if (!dish) return [];
        return Array.from({ length: item.quantity }, (_, i) =>
          plate(dish, `${entry.key}#${round}-${dish.id}-${i}`, false),
        );
      }),
    ).flat();
  });
}
