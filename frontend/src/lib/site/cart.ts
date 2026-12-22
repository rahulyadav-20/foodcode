import type { Catalog, Dish, Feast } from "./types";

/*
 * The order list kept in the visitor's browser. It stores only what was chosen;
 * names and prices always come from the current menu. When ordering arrives,
 * the server works out the price again.
 */

export type DishChoice = { type: "dish"; id: string; sizeId: string | null; addonIds: string[] };
export type FeastChoice = { type: "feast"; id: string };
export type Choice = DishChoice | FeastChoice;
export type CartLine = Choice & { qty: number };

export const MAX_QTY = 20;

export function lineKey(choice: Choice): string {
  return choice.type === "feast"
    ? `feast:${choice.id}`
    : `dish:${choice.id}:${choice.sizeId ?? "full"}:${[...choice.addonIds].sort().join(",")}`;
}

export function findDish(catalog: Catalog, id: string): Dish | undefined {
  for (const category of catalog.categories) {
    const dish = category.dishes.find((entry) => entry.id === id);
    if (dish) return dish;
  }
}

export type PricedLine = {
  key: string;
  line: CartLine;
  name: string;
  detail: string;
  unitPaise: number;
  totalPaise: number;
  problem: "sold_out" | "gone" | null;
  dish?: Dish;
  feast?: Feast;
};

export function priceLine(line: CartLine, catalog: Catalog): PricedLine {
  const base = { key: lineKey(line), line };
  const gone: PricedLine = {
    ...base,
    name: "No longer on the menu",
    detail: "",
    unitPaise: 0,
    totalPaise: 0,
    problem: "gone",
  };

  if (line.type === "feast") {
    const feast = catalog.feasts.find((entry) => entry.id === line.id);
    if (!feast) return gone;
    return {
      ...base,
      feast,
      name: feast.name,
      detail: feast.serves,
      unitPaise: feast.pricePaise,
      totalPaise: feast.soldOut ? 0 : feast.pricePaise * line.qty,
      problem: feast.soldOut ? "sold_out" : null,
    };
  }

  const dish = findDish(catalog, line.id);
  if (!dish) return gone;
  const size = line.sizeId ? dish.sizes.find((entry) => entry.id === line.sizeId) : null;
  const addons = line.addonIds.map((id) => dish.addons.find((entry) => entry.id === id));
  if (size === undefined || addons.some((addon) => !addon)) {
    return { ...gone, name: dish.name, detail: "This choice is no longer offered" };
  }
  const unitPaise = addons.reduce(
    (sum, addon) => sum + addon!.pricePaise,
    size ? size.pricePaise : dish.pricePaise,
  );
  const sizeName = size ? size.name : dish.sizes.length ? "Full" : "";
  return {
    ...base,
    dish,
    name: dish.name,
    detail: [sizeName, ...addons.map((addon) => addon!.name)].filter(Boolean).join(", "),
    unitPaise,
    totalPaise: dish.soldOut ? 0 : unitPaise * line.qty,
    problem: dish.soldOut ? "sold_out" : null,
  };
}

/** Sold-out and removed lines stay in the list but are not counted. */
export function summarize(lines: CartLine[], catalog: Catalog) {
  const priced = lines.map((line) => priceLine(line, catalog));
  const counted = priced.filter((line) => !line.problem);
  return {
    lines: priced,
    totalPaise: counted.reduce((sum, line) => sum + line.totalPaise, 0),
    count: counted.reduce((sum, line) => sum + line.line.qty, 0),
  };
}

/** A sold-out dish, or one that has left the menu, cannot be added. */
export function canAdd(choice: Choice, catalog: Catalog): boolean {
  return priceLine({ ...choice, qty: 1 }, catalog).problem === null;
}

export function addChoice(lines: CartLine[], choice: Choice): CartLine[] {
  const key = lineKey(choice);
  if (!lines.some((line) => lineKey(line) === key)) return [...lines, { ...choice, qty: 1 }];
  return lines.map((line) =>
    lineKey(line) === key ? { ...line, qty: Math.min(line.qty + 1, MAX_QTY) } : line,
  );
}

/** Adds a dish several times at once, as when an order is spoken. */
export function addChoiceTimes(lines: CartLine[], choice: Choice, times: number): CartLine[] {
  const key = lineKey(choice);
  const count = Math.max(1, Math.trunc(times));
  const existing = lines.find((line) => lineKey(line) === key);
  if (!existing) return [...lines, { ...choice, qty: Math.min(count, MAX_QTY) }];
  return lines.map((line) => (line === existing ? { ...line, qty: Math.min(line.qty + count, MAX_QTY) } : line));
}

/** A quantity of 0 removes the line. */
export function setQty(lines: CartLine[], key: string, qty: number): CartLine[] {
  return lines.flatMap((line) => {
    if (lineKey(line) !== key) return [line];
    return qty <= 0 ? [] : [{ ...line, qty: Math.min(qty, MAX_QTY) }];
  });
}

/** Browser storage can hold anything, so every field is checked. */
export function parseCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): CartLine[] => {
    const { type, id, qty, sizeId, addonIds } = (entry ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !Number.isInteger(qty)) return [];
    const count = Math.min(Math.max(qty as number, 0), MAX_QTY);
    if (count === 0) return [];
    if (type === "feast") return [{ type, id, qty: count }];
    if (type !== "dish") return [];
    return [
      {
        type,
        id,
        qty: count,
        sizeId: typeof sizeId === "string" ? sizeId : null,
        addonIds: Array.isArray(addonIds) ? addonIds.filter((a) => typeof a === "string") : [],
      },
    ];
  });
}
