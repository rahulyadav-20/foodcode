import { describe, expect, it } from "vitest";

import type { Catalog, Dish } from "@/lib/site/types";
import { parseOrder, romanize, skeleton, wordsOf } from "@/lib/voice";

/** Dish names are as printed on the real menu card. */
const NAMES = [
  "Veg Manchow Soup",
  "Veg Hot & Sour Soup",
  "Chicken Manchow Soup",
  "Chicken Hot & Sour Soup",
  "Veg Manchurian Dry",
  "Veg Manchurian Gravy",
  "Soyabin Chilly",
  "Paneer Chilly",
  "Chicken Chilly Dry",
  "Chicken Schezwan Rice",
  "Veg Fried Rice",
  "Chicken Fried Rice",
  "Egg Fried Rice",
  "Veg Tripple Rice",
  "Chicken Hakka Noodles",
  "Veg Hakka Noodles",
];

const dish = (name: string, extra: Partial<Dish> = {}): Dish => ({
  id: name,
  name,
  description: "",
  diet: "veg",
  tag: null,
  soldOut: false,
  pricePaise: 15000,
  sizes: [{ id: `${name}-half`, name: "Half", pricePaise: 9000 }],
  addons: [],
  art: null,
  photo: null,
  ...extra,
});

const catalog = (soldOut: string[] = []): Catalog => ({
  taxIncluded: true,
  gstPercent: 5,
  discount: { enabled: false, percent: 0, maxPaise: 0, minPaise: 0 },
  categories: [{ id: "c", slug: "c", name: "C", veg: true, dishes: NAMES.map((name) => dish(name, { soldOut: soldOut.includes(name) })) }],
  feasts: [],
});

/** One line, said as: quantity, dish, size. */
const heard = (text: string, menu = catalog()) =>
  parseOrder(text, menu).lines.map((line) => [line.qty, line.options[0]!.name, line.options[0]!.detail, line.sure] as const);

describe("writing Hindi in English letters", () => {
  it("reads Devanagari the way it sounds", () => {
    expect(romanize("चिकन")).toBe("chikan");
    expect(romanize("फ्राइड")).toBe("fraaid");
    expect(romanize("दो")).toBe("do");
    expect(romanize("तीन")).toBe("teen");
    expect(romanize("पांच")).toBe("paanch");
    expect(romanize("१२")).toBe("12");
  });

  it("makes different spellings of one sound the same", () => {
    expect(skeleton("chicken")).toBe(skeleton("chikan"));
    expect(skeleton("fried")).toBe(skeleton(romanize("फ्राइड")));
    expect(skeleton("rice")).toBe(skeleton(romanize("राइस")));
    expect(skeleton("veg")).toBe(skeleton("vej"));
  });

  it("treats the spellings of Schezwan, Chilly and Tripple as one word", () => {
    expect(wordsOf("szechuan chilli triple")).toEqual(["schezwan", "chilly", "tripple"]);
  });
});

describe("reading a spoken order", () => {
  it("takes a quantity, a dish and a size", () => {
    expect(heard("two chicken fried rice")).toEqual([[2, "Chicken Fried Rice", "Full", true]]);
    expect(heard("half chicken fried rice")).toEqual([[1, "Chicken Fried Rice", "Half", true]]);
    expect(heard("3 chicken hakka noodles full")).toEqual([[3, "Chicken Hakka Noodles", "Full", true]]);
  });

  it("takes several dishes in one go", () => {
    expect(heard("two chicken fried rice and one half veg hakka noodles")).toEqual([
      [2, "Chicken Fried Rice", "Full", true],
      [1, "Veg Hakka Noodles", "Half", true],
    ]);
    expect(heard("2 chicken fried rice 1 egg fried rice 3 paneer chilly").map((row) => row[0])).toEqual([2, 1, 3]);
  });

  it("takes Hindi number words in English letters", () => {
    expect(heard("do chicken fried rice aur ek half veg hakka noodles")).toEqual([
      [2, "Chicken Fried Rice", "Full", true],
      [1, "Veg Hakka Noodles", "Half", true],
    ]);
    expect(heard("teen paneer chilly")[0]![0]).toBe(3);
    expect(heard("paneer chilly aadha")[0]).toEqual([1, "Paneer Chilly", "Half", true]);
  });

  it("takes Hindi in Devanagari letters", () => {
    expect(heard("दो चिकन फ्राइड राइस")).toEqual([[2, "Chicken Fried Rice", "Full", true]]);
    expect(heard("एक पनीर चिली हाफ")).toEqual([[1, "Paneer Chilly", "Half", true]]);
    expect(heard("तीन वेज हक्का नूडल्स")[0]![0]).toBe(3);
  });

  it("copes with the ways people spell and say a dish", () => {
    expect(heard("one chicken szechuan rice")[0]![1]).toBe("Chicken Schezwan Rice");
    expect(heard("veg triple rice")[0]![1]).toBe("Veg Tripple Rice");
    expect(heard("paneer chilli")[0]![1]).toBe("Paneer Chilly");
    expect(heard("soya bean chilli")[0]![1]).toBe("Soyabin Chilly");
  });

  it("keeps an 'and' that is part of a dish name", () => {
    expect(heard("two veg hot and sour soup")).toEqual([[2, "Veg Hot & Sour Soup", "Full", true]]);
    expect(heard("chicken hot and sour soup and veg manchow soup").map((row) => row[1])).toEqual([
      "Chicken Hot & Sour Soup",
      "Veg Manchow Soup",
    ]);
  });

  it("ignores polite words", () => {
    expect(heard("bhaiya please two chicken fried rice dena")).toEqual([[2, "Chicken Fried Rice", "Full", true]]);
    expect(heard("give me one veg fried rice please")).toEqual([[1, "Veg Fried Rice", "Full", true]]);
    expect(heard("chicken fried rice de do")[0]![0]).toBe(1);
  });

  it("puts a number said after the dish with that dish", () => {
    expect(heard("chicken fried rice 2")[0]![0]).toBe(2);
  });

  it("shows the choices when a name fits several dishes", () => {
    const [line] = parseOrder("fried rice", catalog()).lines;
    expect(line!.sure).toBe(false);
    expect(line!.options.map((option) => option.name).sort()).toEqual(["Chicken Fried Rice", "Egg Fried Rice", "Veg Fried Rice"]);
    expect(parseOrder("manchurian", catalog()).lines[0]!.options.map((o) => o.name)).toContain("Veg Manchurian Gravy");
  });

  it("says so when a dish is not understood or is sold out", () => {
    const result = parseOrder("two pizza and one chicken fried rice", catalog());
    expect(result.lines.map((line) => line.options[0]!.name)).toEqual(["Chicken Fried Rice"]);
    expect(result.unheard).toEqual(["pizza"]);
    expect(parseOrder("one egg fried rice", catalog(["Egg Fried Rice"]))).toMatchObject({ lines: [], soldOut: ["Egg Fried Rice"] });
  });

  it("says a dish has no half size when it has none", () => {
    const menu = catalog();
    menu.categories[0]!.dishes[0]!.sizes = [];
    expect(heard("half veg manchow soup", menu)[0]![2]).toBe("No half size: full price");
  });

  it("never goes over the most one line can hold, and ignores nonsense", () => {
    expect(parseOrder("20 chicken fried rice", catalog()).lines[0]!.qty).toBe(20);
    expect(parseOrder("", catalog())).toEqual({ lines: [], unheard: [], soldOut: [] });
    expect(parseOrder("constructor toString two", catalog()).lines).toEqual([]);
  });
});
