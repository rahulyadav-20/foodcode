import { z } from "zod";

import { PLATE_DEFAULTS, type PlateKind } from "@/lib/plate-art";

/*
 * Putting a menu into the system from a file or a photo. This file holds the
 * parts that need no network: reading a spreadsheet saved as CSV, guessing what
 * a dish is, and working out what is new. A photo is read in menu-ai.ts.
 */

export const MAX_IMPORT = 300;

/** A dish as the owner sees it before adding: prices in rupees, empty until known. */
export type ReviewRow = {
  category: string;
  name: string;
  diet: "veg" | "non_veg";
  full: number | null;
  half: number | null;
};

const rupees = z.number().positive("Enter a price.").max(100_000, "That price is too high.");

/** What may be added. Checked again on the server, whatever the browser sent. */
export const importRowSchema = z.object({
  category: z.string().trim().min(1, "Every dish needs a section.").max(60, "A section name can have at most 60 characters."),
  name: z.string().trim().min(1, "Every dish needs a name.").max(80, "A dish name can have at most 80 characters."),
  diet: z.enum(["veg", "non_veg"]),
  full: rupees,
  half: rupees.nullable(),
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z.array(importRowSchema).min(1, "Choose at least one dish.").max(MAX_IMPORT, `Add at most ${MAX_IMPORT} dishes at a time.`);

const NON_VEG = /\b(chicken|egg|eggs|mutton|fish|prawn|prawns|keema|lamb|beef|pork|crab|seafood|anda|non[- ]?veg)\b/i;

/** Veg unless the name or section says otherwise. The owner can change it. */
export function guessDiet(name: string, category = ""): "veg" | "non_veg" {
  return NON_VEG.test(`${name} ${category}`) ? "non_veg" : "veg";
}

/** Which drawing a dish gets until it has a photo. */
export function guessPlate(name: string, category = ""): PlateKind {
  const text = `${name} ${category}`.toLowerCase();
  if (/noodle|chowmein|chow mein|hakka|pasta|maggi/.test(text)) return "noodles";
  if (/rice|biryani|pulao|khichdi/.test(text)) return "rice";
  if (/roti|naan|paratha|kulcha|bread|puri|bhatura|toast/.test(text)) return "bread";
  if (/roll|wrap|dosa|frankie|burger|sandwich/.test(text)) return "roll";
  if (/tikka|kebab|kabab|lollipop|tandoori|skewer|seekh/.test(text)) return "skewer";
  if (/lassi|juice|shake|tea|coffee|soda|mojito|drink|cola|water|mocktail/.test(text)) return "glass";
  if (/ice ?cream|gulab|jamun|halwa|kheer|rasmalai|dessert|sweet|cake|brownie/.test(text)) return "sweet";
  if (/soup|dal|gravy|curry|masala|paneer butter|korma/.test(text)) return "bowl";
  if (/dry|chilly|chilli|crispy|65|manchurian|fry|fried|pakora|starter/.test(text)) return "dry";
  return "bowl";
}

export const plateFor = (name: string, category: string) => {
  const kind = guessPlate(name, category);
  return { kind, ...PLATE_DEFAULTS[kind] };
};

/** The same dish typed two ways: case, spaces and marks do not matter. */
export const sameName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** What adding these dishes would do, given what the menu already has. */
export function planImport(
  rows: ImportRow[],
  existing: { categories: string[]; dishes: string[] },
): { add: ImportRow[]; skipped: ImportRow[]; newCategories: string[] } {
  const known = new Set(existing.dishes.map(sameName));
  const categories = new Map(existing.categories.map((name) => [name.toLowerCase(), name]));
  const add: ImportRow[] = [];
  const skipped: ImportRow[] = [];
  const newCategories: string[] = [];
  for (const row of rows) {
    if (known.has(sameName(row.name))) {
      skipped.push(row);
      continue;
    }
    known.add(sameName(row.name));
    // A section already on the menu keeps its own spelling.
    const section = categories.get(row.category.toLowerCase());
    if (!section) {
      categories.set(row.category.toLowerCase(), row.category);
      newCategories.push(row.category);
    }
    add.push({ ...row, category: section ?? row.category });
  }
  return { add, skipped, newCategories };
}

// ------------------------------------------------------------------ CSV

/** A spreadsheet saved as CSV, with commas, tabs or semicolons, and "quoted, text". */
function cells(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const separator = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((entry) => entry.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell);
  if (row.some((entry) => entry.trim())) rows.push(row);
  return rows;
}

const HEADERS: Record<string, "category" | "name" | "diet" | "half" | "full"> = {
  category: "category", section: "category", group: "category", menu: "category",
  name: "name", dish: "name", item: "name", "dish name": "name", "item name": "name",
  diet: "diet", type: "diet", veg: "diet", "veg/non-veg": "diet", "veg or non-veg": "diet",
  half: "half", "half price": "half", "half plate": "half",
  full: "full", price: "full", "full price": "full", rate: "full", "full plate": "full", mrp: "full",
};

/** "₹1,250/-", "Rs. 90" and "90.50" are all prices. Empty or nonsense gives null. */
export function readPrice(value: string | undefined): number | null {
  const clean = (value ?? "").replace(/[₹,\s]|rs\.?|inr|\/-/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 ? n : null;
}

function readDiet(value: string | undefined, name: string, category: string): "veg" | "non_veg" {
  const text = (value ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (["nonveg", "nv", "n", "nonvegetarian", "red"].includes(text)) return "non_veg";
  if (["veg", "v", "vegetarian", "green"].includes(text)) return "veg";
  return guessDiet(name, category);
}

export const CSV_EXAMPLE = [
  "Category,Name,Diet,Half,Full",
  "Veg Soup,Veg Manchow Soup,veg,50,90",
  "Non-Veg Starters,Chicken Lollipop,non_veg,110,190",
  "Breads,Butter Naan,veg,,40",
].join("\n");

/** Reads a menu saved as CSV. A line that cannot be used is named, not guessed at. */
export function parseMenuCsv(text: string): { rows: ReviewRow[]; problems: string[] } {
  const table = cells(text.replace(/^﻿/, ""));
  const head = table[0]?.map((cell) => HEADERS[cell.trim().toLowerCase()]) ?? [];
  if (!head.includes("name") || !head.includes("full")) {
    return { rows: [], problems: ["The first line must name the columns: Category, Name, Diet, Half and Full (Diet and Half may be left out)."] };
  }
  const rows: ReviewRow[] = [];
  const problems: string[] = [];
  table.slice(1).forEach((line, i) => {
    const at = (column: string) => line[head.indexOf(column as (typeof head)[number])];
    const name = (at("name") ?? "").trim();
    const category = (at("category") ?? "").trim() || "Menu";
    if (!name) return;
    const full = readPrice(at("full"));
    const half = readPrice(at("half"));
    if (full === null) problems.push(`Line ${i + 2}: ${name} has no price, so it is left out.`);
    else rows.push({ category, name, diet: readDiet(at("diet"), name, category), full, half });
  });
  if (rows.length === 0 && problems.length === 0) problems.push("No dishes were found in the file.");
  return { rows: rows.slice(0, MAX_IMPORT), problems: rows.length > MAX_IMPORT ? [...problems, `Only the first ${MAX_IMPORT} dishes are used.`] : problems };
}
