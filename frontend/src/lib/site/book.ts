/** How the menu is laid out as a book: which side of which sheet holds what. */
import type { Category, Dish } from "./types";

/** More than this and the buttons get too small to tap on a phone. */
export const DISHES_PER_PAGE = 5;

export type Face =
  | { kind: "cover" }
  | { kind: "contents"; entries: { category: Category; page: number }[] }
  | { kind: "dishes"; category: Category; dishes: Dish[]; part: number; parts: number }
  | { kind: "ready" }
  | { kind: "back" };

/** Long sections are shared out evenly, so no page is left with a single dish. */
export function splitDishes(dishes: Dish[]): Dish[][] {
  const parts = Math.ceil(dishes.length / DISHES_PER_PAGE);
  const size = Math.ceil(dishes.length / parts);
  return Array.from({ length: parts }, (_, i) => dishes.slice(i * size, (i + 1) * size));
}

/** Always an even number of faces, because every sheet has two sides. */
export function bookFaces(categories: Category[]): Face[] {
  const dishes: Face[] = [];
  const entries: { category: Category; page: number }[] = [];
  for (const category of categories) {
    if (category.dishes.length === 0) continue;
    // The cover is face 0 and the contents are page 1.
    entries.push({ category, page: dishes.length + 2 });
    const parts = splitDishes(category.dishes);
    parts.forEach((part, i) => dishes.push({ kind: "dishes", category, dishes: part, part: i + 1, parts: parts.length }));
  }
  const faces: Face[] = [{ kind: "cover" }, { kind: "contents", entries }, ...dishes];
  if (faces.length % 2 === 0) faces.push({ kind: "ready" });
  return [...faces, { kind: "back" }];
}

/** How many sheets lie on the left when this face can be read. */
export const sheetsTurned = (face: number, wide: boolean) => (wide ? Math.ceil(face / 2) : face);
