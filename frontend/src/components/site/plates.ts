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

/** Where plates go, as fractions of the table's half width. Places for 4 first. */
export const PLACES: [number, number][] = [
  [0, 0.66], [0, -0.66], [0.66, 0], [-0.66, 0],
  [-0.48, 0.48], [0.48, -0.48], [0.48, 0.48], [-0.48, -0.48],
  [0, 0], [0.3, 0.18], [-0.3, -0.18], [-0.18, 0.3],
];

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
