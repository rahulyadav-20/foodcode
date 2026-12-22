"use server";

import { authorize } from "@/lib/auth/session";
import { menuReadingConfigured, MENU_PHOTO_TYPES, readMenuWithClaude } from "@/lib/menu-ai";
import { importSchema, parseMenuCsv, planImport, plateFor, type ReviewRow } from "@/lib/menu-import";
import { withinRateLimit } from "@/lib/rate-limit";
import { revalidateMenu } from "@/lib/revalidate";
import { uniqueSlug } from "@/lib/slug";

/** The server's body limit is 4 MB, with room for the form around the file. */
const MAX_BYTES = 3_800_000;

export type ReadResult =
  | { ok: true; rows: ReviewRow[]; notes: string[] }
  | { ok: false; message: string };

/** Reads a CSV, a photo or a PDF of a menu. Nothing is saved: the owner checks the list first. */
export async function readMenu(formData: FormData): Promise<ReadResult> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a file first." };
  if (file.size > MAX_BYTES) return { ok: false, message: "That file is too big. Use a picture under 3.5 MB, or send the menu a page at a time." };

  const isCsv = /\.(csv|tsv|txt)$/i.test(file.name) || file.type === "text/csv" || file.type === "text/plain";
  if (isCsv) {
    const { rows, problems } = parseMenuCsv(await file.text());
    return rows.length ? { ok: true, rows, notes: problems } : { ok: false, message: problems[0] ?? "No dishes were found." };
  }

  const isPicture = (MENU_PHOTO_TYPES as readonly string[]).includes(file.type);
  if (!isPicture && file.type !== "application/pdf") {
    return { ok: false, message: "Use a CSV file, a photo (JPEG, PNG or WebP) or a PDF." };
  }
  if (!menuReadingConfigured()) {
    return { ok: false, message: "Reading a photo needs a Claude key. Add ANTHROPIC_API_KEY to the website's settings, or use a CSV file." };
  }
  // Each photo costs a little, so one person cannot press the button all day.
  if (!(await withinRateLimit(`menu-read:${ctx.staff.id}`, 8, 3600))) {
    return { ok: false, message: "That is enough menu photos for an hour. Check the list you have, or try later." };
  }
  return readMenuWithClaude({ bytes: new Uint8Array(await file.arrayBuffer()), type: file.type });
}

export type AddResult =
  | { ok: true; added: number; skipped: number; newCategories: number }
  | { ok: false; message: string };

/** Adds the checked dishes. A dish already on the menu is left alone, never overwritten. */
export async function addMenuDishes(input: unknown): Promise<AddResult> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the list." };

  const db = ctx.supabase;
  const [categories, dishes] = await Promise.all([
    db.from("categories").select("id, slug, name, sort_order"),
    db.from("menu_items").select("slug, name, sort_order"),
  ]);
  if (categories.error || dishes.error) return { ok: false, message: "The menu could not be read. Try again." };

  const plan = planImport(parsed.data, { categories: categories.data.map((row) => row.name), dishes: dishes.data.map((row) => row.name) });
  if (plan.add.length === 0) return { ok: true, added: 0, skipped: plan.skipped.length, newCategories: 0 };

  const categoryId = new Map(categories.data.map((row) => [row.name.toLowerCase(), row.id]));
  if (plan.newCategories.length) {
    const taken = categories.data.map((row) => row.slug);
    const last = Math.max(0, ...categories.data.map((row) => row.sort_order));
    const made = await db
      .from("categories")
      .insert(
        plan.newCategories.map((name, i) => {
          const slug = uniqueSlug(name, taken);
          taken.push(slug);
          return { name, slug, sort_order: last + (i + 1) * 10 };
        }),
      )
      .select("id, name");
    if (made.error) return { ok: false, message: "A new section could not be added. Nothing was added." };
    for (const row of made.data) categoryId.set(row.name.toLowerCase(), row.id);
  }

  const taken = dishes.data.map((row) => row.slug);
  const last = Math.max(0, ...dishes.data.map((row) => row.sort_order));
  const items = plan.add.map((dish, i) => {
    const slug = uniqueSlug(dish.name, taken);
    taken.push(slug);
    return {
      slug,
      name: dish.name,
      category_id: categoryId.get(dish.category.toLowerCase())!,
      diet: dish.diet,
      price_paise: Math.round(dish.full * 100),
      art: plateFor(dish.name, dish.category),
      sort_order: last + i + 1,
    };
  });
  const added = await db.from("menu_items").insert(items).select("id, slug");
  if (added.error) return { ok: false, message: "The dishes could not be added. Nothing was added." };

  const half = new Map(plan.add.map((dish, i) => [items[i]!.slug, dish.half]));
  const sizes = added.data.flatMap((row) => {
    const price = half.get(row.slug);
    return price ? [{ item_id: row.id, kind: "size" as const, name: "Half", price_paise: Math.round(price * 100) }] : [];
  });
  if (sizes.length) {
    const options = await db.from("item_options").insert(sizes);
    if (options.error) {
      // A dish without its Half price would be sold wrongly, so none of them stay.
      await db.from("menu_items").delete().in("id", added.data.map((row) => row.id));
      return { ok: false, message: "The Half prices could not be saved. Nothing was added." };
    }
  }

  revalidateMenu();
  return { ok: true, added: added.data.length, skipped: plan.skipped.length, newCategories: plan.newCategories.length };
}
