import { describe, expect, it } from "vitest";

import { bookFaces, sheetsTurned } from "@/lib/site/book";
import type { Category, Dish } from "@/lib/site/types";

const section = (name: string, count: number): Category => ({
  id: name,
  slug: name,
  name,
  veg: true,
  dishes: Array.from({ length: count }, (_, i) => ({ id: `${name}${i}` }) as Dish),
});

describe("the menu book", () => {
  it("holds every dish once, on an even number of faces, whatever the menu", () => {
    for (const counts of [[1], [2, 4, 5, 7], [2, 4, 5, 7, 8, 9, 5, 7], [23]]) {
      const menu = counts.map((count, i) => section(`s${i}`, count));
      const faces = bookFaces(menu);
      expect(faces.length % 2).toBe(0);
      const ids = faces.flatMap((face) => (face.kind === "dishes" ? face.dishes.map((dish) => dish.id) : []));
      expect(ids).toEqual(menu.flatMap((entry) => entry.dishes.map((dish) => dish.id)));
    }
  });

  it("lists each section at the page it starts on", () => {
    const faces = bookFaces([section("a", 2), section("empty", 0), section("b", 9), section("c", 3)]);
    const contents = faces[1];
    if (contents.kind !== "contents") throw new Error("no contents");
    expect(contents.entries.map((entry) => entry.page)).toEqual([2, 3, 5]);
    for (const { category, page } of contents.entries) {
      expect(faces[page]).toMatchObject({ kind: "dishes", category, part: 1 });
    }
  });

  it("turns two faces at a time on a wide screen and one on a phone", () => {
    expect([0, 1, 2, 3, 4].map((face) => sheetsTurned(face, true))).toEqual([0, 1, 1, 2, 2]);
    expect(sheetsTurned(3, false)).toBe(3);
  });
});
