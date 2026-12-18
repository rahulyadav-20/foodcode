/** Reads the menu and feasts out of the original single-page design. */
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { z } from "zod";

import { rupeesToPaise } from "../../src/lib/money";
import { PLATE_DEFAULTS, PLATE_KINDS } from "../../src/lib/plate-art";
import { slugify } from "../../src/lib/slug";

const legacySchema = z.object({
  cats: z.array(z.string()),
  menu: z.array(
    z.object({
      id: z.string(),
      n: z.string(),
      c: z.string(),
      p: z.number().int().positive(),
      t: z.string().optional(),
      d: z.string(),
      k: z.enum(PLATE_KINDS),
      a: z.string().optional(),
      b: z.string().optional(),
    }),
  ),
  feasts: z.array(
    z.object({
      id: z.string(),
      n: z.string(),
      p: z.number().int().positive(),
      t: z.string().optional(),
      s: z.string(),
      l: z.array(z.string()),
    }),
  ),
});

/*
 * The old page did not record these two things. Both are read from the dish
 * names and feast text, and the owner should confirm them.
 */
const NON_VEG = new Set(["ct", "c65", "bc", "rj", "hcb"]);

const FEAST_DISHES: Record<string, [dishId: string, quantity: number][]> = {
  f1: [["pt", 1], ["ct", 1], ["hb", 1]],
  f2: [["hcb", 1], ["vb", 1], ["gj", 1]],
  f3: [["bc", 1], ["dm", 1], ["gn", 2], ["jr", 1], ["ch", 2]],
  f4: [["rj", 1], ["pl", 1], ["dm", 1], ["jr", 1], ["bn", 1], ["rm", 1]],
};

function paise(rupees: number): number {
  const value = rupeesToPaise(String(rupees));
  if (value === null) throw new Error(`Unexpected price: ${rupees}`);
  return value;
}

export function readLegacyMenu(path: string | URL) {
  const html = readFileSync(path, "utf8");
  const start = html.indexOf("const cats=");
  const end = html.indexOf("const byId=");
  if (start < 0 || end < start) throw new Error("The menu data was not found in the old page.");

  // Run only the three data declarations, in an empty sandbox.
  const result = runInNewContext(`${html.slice(start, end)}\n;({ cats, menu, feasts })`, {}, {
    timeout: 1000,
  });
  const data = legacySchema.parse(JSON.parse(JSON.stringify(result)));

  const categories = data.cats
    .filter((name) => name !== "All")
    .map((name, i) => ({ slug: slugify(name), name, sort_order: (i + 1) * 10 }));

  const dishes = data.menu.map((dish, i) => ({
    category: slugify(dish.c),
    slug: slugify(dish.n),
    name: dish.n,
    description: dish.d,
    price_paise: paise(dish.p),
    diet: NON_VEG.has(dish.id) ? "non_veg" : "veg",
    tag: dish.t ?? null,
    art: {
      kind: dish.k,
      a: dish.a ?? PLATE_DEFAULTS[dish.k].a,
      b: dish.b ?? PLATE_DEFAULTS[dish.k].b,
    },
    sort_order: (i + 1) * 10,
  }));

  const slugById = new Map(data.menu.map((dish) => [dish.id, slugify(dish.n)]));
  const feasts = data.feasts.map((feast, i) => ({
    slug: slugify(feast.n),
    name: feast.n,
    serves: feast.s,
    includes: feast.l,
    price_paise: paise(feast.p),
    tag: feast.t ?? null,
    sort_order: (i + 1) * 10,
    items: (FEAST_DISHES[feast.id] ?? []).map(([dishId, quantity]) => {
      const slug = slugById.get(dishId);
      if (!slug) throw new Error(`Feast ${feast.n} refers to unknown dish ${dishId}.`);
      return { slug, quantity };
    }),
  }));

  return { categories, dishes, feasts };
}
