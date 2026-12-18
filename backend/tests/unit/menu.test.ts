import { describe, expect, it } from "vitest";

import { MENU } from "../../scripts/lib/menu";

const dish = (name: string) => MENU.dishes.find((d) => d.name === name);

describe("the restaurant's menu", () => {
  it("has 47 dishes in 8 sections", () => {
    expect(MENU.dishes).toHaveLength(47);
    expect(MENU.categories.map((c) => c.name)).toEqual([
      "Veg Soup",
      "Non-Veg Soup",
      "Veg Starters",
      "Non-Veg Starters",
      "Veg Rice",
      "Non-Veg Rice",
      "Veg Noodles",
      "Non-Veg Noodles",
    ]);
    expect(new Set(MENU.dishes.map((d) => d.slug)).size).toBe(47);
  });

  it("keeps the printed half and full prices, in paise", () => {
    expect(dish("Veg Manchow Soup")).toMatchObject({ half_paise: 5000, price_paise: 9000 });
    expect(dish("Chicken Lollipop")).toMatchObject({ half_paise: 12000, price_paise: 19000 });
    expect(dish("Chicken Manchurian Rice")).toMatchObject({ half_paise: 14000, price_paise: 22000 });
    expect(dish("Chicken Tripple Noodles")).toMatchObject({ half_paise: 14000, price_paise: 22000 });
    for (const d of MENU.dishes) expect(d.half_paise, d.name).toBeLessThan(d.price_paise);
    // A checksum of the whole card, so a mistyped price is noticed.
    expect(MENU.dishes.reduce((sum, d) => sum + d.half_paise, 0)).toBe(468_000);
    expect(MENU.dishes.reduce((sum, d) => sum + d.price_paise, 0)).toBe(742_000);
  });

  it("follows the card's veg and non-veg sections", () => {
    expect(MENU.dishes.filter((d) => d.diet === "veg")).toHaveLength(20);
    expect(MENU.dishes.filter((d) => d.diet === "non_veg")).toHaveLength(27);
    expect(dish("Egg Fried Rice")?.diet).toBe("non_veg");
    expect(dish("Paneer Chilly")?.diet).toBe("veg");
  });

  it("gives every dish a drawing", () => {
    for (const d of MENU.dishes) expect(d.art, d.name).toBeDefined();
  });
});
