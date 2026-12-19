import { describe, expect, it } from "vitest";

import { platesFor } from "@/components/site/plates";
import { addChoice, canAdd, MAX_QTY, parseCart, setQty, summarize, type CartLine } from "@/lib/site/cart";
import { formatTime } from "@/lib/site/hours";
import type { Catalog, Dish } from "@/lib/site/types";

const dish = (id: string, extra: Partial<Dish> = {}): Dish => ({
  id,
  name: id,
  description: "",
  diet: "veg",
  tag: null,
  soldOut: false,
  pricePaise: 9000,
  sizes: [{ id: `${id}-half`, name: "Half", pricePaise: 5000 }],
  addons: [{ id: `${id}-egg`, name: "Egg", pricePaise: 1500 }],
  art: null,
  photo: null,
  ...extra,
});

const catalog: Catalog = {
  taxIncluded: true,
  gstPercent: 5,
  discount: { enabled: false, percent: 0, maxPaise: 0, minPaise: 0 },
  categories: [{ id: "c", slug: "c", name: "C", veg: true, dishes: [dish("soup"), dish("rice", { soldOut: true })] }],
  feasts: [
    {
      id: "feast",
      name: "Feast",
      serves: "Serves 2",
      includes: [],
      pricePaise: 30000,
      tag: null,
      soldOut: false,
      photo: null,
      items: [{ dishId: "soup", quantity: 2 }],
    },
  ],
};

const half = { type: "dish", id: "soup", sizeId: "soup-half", addonIds: [] } as const;
const full = { type: "dish", id: "soup", sizeId: null, addonIds: ["soup-egg"] } as const;
const choose = (...choices: Parameters<typeof addChoice>[1][]) => choices.reduce(addChoice, [] as CartLine[]);

describe("the order list", () => {
  it("keeps one line per size and extra, and totals them", () => {
    const lines = choose({ ...half, addonIds: [] }, { ...half, addonIds: [] }, { ...full, addonIds: ["soup-egg"] });
    const summary = summarize(lines, catalog);
    expect(summary.lines.map((line) => [line.detail, line.line.qty, line.totalPaise])).toEqual([
      ["Half", 2, 10000],
      ["Full, Egg", 1, 10500],
    ]);
    expect(summary.totalPaise).toBe(20500);
    expect(summary.count).toBe(3);
  });

  it("refuses sold-out and unknown dishes", () => {
    const soldOut = { type: "dish", id: "rice", sizeId: null, addonIds: [] as string[] } as const;
    expect(canAdd({ ...soldOut, addonIds: [] }, catalog)).toBe(false);
    expect(canAdd({ ...soldOut, id: "gone", addonIds: [] }, catalog)).toBe(false);
    expect(canAdd({ ...half, addonIds: [] }, catalog)).toBe(true);
  });

  it("does not count a line that has since sold out or left the menu", () => {
    const summary = summarize(
      [
        { type: "dish", id: "rice", sizeId: null, addonIds: [], qty: 2 },
        { type: "dish", id: "soup", sizeId: "removed-size", addonIds: [], qty: 1 },
        { type: "feast", id: "feast", qty: 1 },
      ],
      catalog,
    );
    expect(summary.lines.map((line) => line.problem)).toEqual(["sold_out", "gone", null]);
    expect(summary.totalPaise).toBe(30000);
  });

  it("caps quantities and removes a line at zero", () => {
    const [line] = summarize(choose({ type: "feast", id: "feast" }), catalog).lines;
    const lines = setQty(choose({ type: "feast", id: "feast" }), line.key, 500);
    expect(lines[0].qty).toBe(MAX_QTY);
    expect(setQty(lines, line.key, 0)).toEqual([]);
  });

  it("ignores anything odd in browser storage", () => {
    expect(parseCart("not json")).toEqual([]);
    expect(parseCart('{"id":1}')).toEqual([]);
    expect(
      parseCart('[null,{"type":"dish","id":"soup","qty":999},{"type":"x","id":"a","qty":1},{"type":"feast","id":"f","qty":-1}]'),
    ).toEqual([{ type: "dish", id: "soup", sizeId: null, addonIds: [], qty: MAX_QTY }]);
  });

  it("puts a plate on the table for every dish, and a feast's dishes too", () => {
    const lines = choose({ ...half, addonIds: [] }, { type: "feast", id: "feast" });
    const plates = platesFor(lines, catalog);
    expect(plates.map((plate) => plate.small)).toEqual([true, false, false]);
    expect(new Set(plates.map((plate) => plate.key)).size).toBe(3);
  });
});

describe("opening hours", () => {
  it("are written the everyday way", () => {
    expect(formatTime("00:05")).toBe("12:05 AM");
    expect(formatTime("12:00")).toBe("12:00 PM");
    expect(formatTime("23:30")).toBe("11:30 PM");
  });
});
