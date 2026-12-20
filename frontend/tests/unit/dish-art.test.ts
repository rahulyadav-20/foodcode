import { describe, expect, it } from "vitest";

import { DISH_PICTURES, pictureName } from "@/lib/dish-art";
import { PLATE_DEFAULTS, PLATE_KINDS, type PlateArtSpec } from "@/lib/plate-art";
import { MENU } from "../../../backend/scripts/lib/menu";

describe("dish pictures", () => {
  it("has one for every dish on the printed menu", () => {
    const missing = MENU.dishes.filter((dish) => !DISH_PICTURES[pictureName(dish.art as PlateArtSpec)]).map((dish) => dish.name);
    expect(missing).toEqual([]);
  });

  it("has one for every kind a new dish can be", () => {
    const missing = PLATE_KINDS.filter((kind) => !DISH_PICTURES[pictureName({ kind, ...PLATE_DEFAULTS[kind] })]);
    expect(missing).toEqual([]);
  });
});
