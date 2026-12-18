/**
 * Imports the old page's menu. Safe to run again: it only adds what is missing
 * and never overwrites something the owner has changed. A dish that was deleted
 * is added again.
 */
import { DEFAULT_SETTINGS } from "../src/lib/settings";
import { adminClientFromEnv } from "./lib/admin-client";
import { readLegacyMenu } from "./lib/legacy-menu";

async function main() {
  const db = adminClientFromEnv();
  const legacy = readLegacyMenu(new URL("../legacy/index.html", import.meta.url));

  const check = <T>({ data, error }: { data: T; error: { message: string } | null }, what: string) => {
    if (error) throw new Error(`${what}: ${error.message}`);
    return data;
  };
  const skipExisting = (onConflict: string) => ({ onConflict, ignoreDuplicates: true });

  check(
    await db.from("settings").upsert([...DEFAULT_SETTINGS], skipExisting("key")),
    "settings",
  );

  check(await db.from("categories").upsert(legacy.categories, skipExisting("slug")), "categories");
  const categories = check(await db.from("categories").select("id, slug"), "categories") ?? [];
  const categoryId = new Map(categories.map((row) => [row.slug, row.id]));

  const newDishes =
    check(
      await db
        .from("menu_items")
        .upsert(
          legacy.dishes.map(({ category, ...dish }) => ({
            ...dish,
            category_id: categoryId.get(category)!,
          })),
          skipExisting("slug"),
        )
        .select("id"),
      "dishes",
    ) ?? [];

  const dishes = check(await db.from("menu_items").select("id, slug"), "dishes") ?? [];
  const dishId = new Map(dishes.map((row) => [row.slug, row.id]));
  const existing = check(await db.from("feasts").select("slug"), "feasts") ?? [];
  const have = new Set(existing.map((row) => row.slug));

  let newFeasts = 0;
  for (const { items, ...feast } of legacy.feasts) {
    if (have.has(feast.slug)) continue;
    check(
      await db.rpc("save_feast", {
        p_feast: { ...feast, is_active: true, is_sold_out: false },
        p_items: items.map((item) => ({ item_id: dishId.get(item.slug)!, quantity: item.quantity })),
      }),
      `feast ${feast.name}`,
    );
    newFeasts += 1;
  }

  console.log(`Added ${newDishes.length} dishes and ${newFeasts} feasts.`);
  console.log(`The database now has ${dishes.length} dishes and ${have.size + newFeasts} feasts.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
