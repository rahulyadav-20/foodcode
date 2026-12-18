import { describe, expect, it } from "vitest";

import { readLegacyMenu } from "../../scripts/lib/legacy-menu";

const legacy = readLegacyMenu(new URL("../../legacy/index.html", import.meta.url));

describe("import from the original page", () => {
  it("finds 23 dishes, 4 feasts and 7 categories", () => {
    expect(legacy.dishes).toHaveLength(23);
    expect(legacy.feasts).toHaveLength(4);
    expect(legacy.categories.map((c) => c.name)).toEqual([
      "Starters",
      "Curries",
      "Biryani",
      "Breads",
      "South",
      "Desserts",
      "Drinks",
    ]);
  });

  it("keeps the prices, converted to paise", () => {
    const price = (slug: string) => legacy.dishes.find((d) => d.slug === slug)?.price_paise;
    expect(price("butter-chicken")).toBe(42000);
    expect(price("butter-naan")).toBe(7000);
    expect(legacy.feasts.map((f) => f.price_paise)).toEqual([89000, 119000, 99000, 169000]);
  });

  it("marks exactly the meat dishes non-veg", () => {
    expect(legacy.dishes.filter((d) => d.diet === "non_veg").map((d) => d.name)).toEqual([
      "Chicken tikka",
      "Chicken 65",
      "Butter chicken",
      "Mutton rogan josh",
      "Hyderabadi chicken biryani",
    ]);
  });

  it("links every feast to real dishes", () => {
    const slugs = new Set(legacy.dishes.map((d) => d.slug));
    for (const feast of legacy.feasts) {
      expect(feast.items.length).toBeGreaterThan(0);
      for (const item of feast.items) expect(slugs.has(item.slug)).toBe(true);
    }
  });
});
