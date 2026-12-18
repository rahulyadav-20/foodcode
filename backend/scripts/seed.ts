/**
 * Loads the restaurant's menu. Safe to run again: it only adds what is missing
 * and never overwrites something the owner has changed. A dish that was deleted
 * is added again.
 */
import { adminClientFromEnv } from "./lib/admin-client";
import { DEFAULT_SETTINGS } from "./lib/default-settings";
import { MENU } from "./lib/menu";

async function main() {
  const db = adminClientFromEnv();

  const check = <T>({ data, error }: { data: T; error: { message: string } | null }, what: string) => {
    if (error) throw new Error(`${what}: ${error.message}`);
    return data;
  };
  const skipExisting = (onConflict: string) => ({ onConflict, ignoreDuplicates: true });

  check(
    await db.from("settings").upsert([...DEFAULT_SETTINGS], skipExisting("key")),
    "settings",
  );

  check(await db.from("categories").upsert(MENU.categories, skipExisting("slug")), "categories");
  const categories = check(await db.from("categories").select("id, slug"), "categories") ?? [];
  const categoryId = new Map(categories.map((row) => [row.slug, row.id]));

  // Only the newly added dishes come back, so their Half price is added once.
  const added =
    check(
      await db
        .from("menu_items")
        // The Half price is not a column on the dish; it is added below as a size.
        .upsert(
          MENU.dishes.map((dish) => ({
            category_id: categoryId.get(dish.category)!,
            slug: dish.slug,
            name: dish.name,
            diet: dish.diet,
            price_paise: dish.price_paise,
            art: dish.art,
            sort_order: dish.sort_order,
          })),
          skipExisting("slug"),
        )
        .select("id, slug"),
      "dishes",
    ) ?? [];

  const halfPrice = new Map(MENU.dishes.map((dish) => [dish.slug, dish.half_paise]));
  if (added.length) {
    check(
      await db.from("item_options").insert(
        added.map((dish) => ({
          item_id: dish.id,
          kind: "size",
          name: "Half",
          price_paise: halfPrice.get(dish.slug)!,
        })),
      ),
      "half prices",
    );
  }

  // The restaurant has one table, for 4. Added only when there is none.
  const tables = await db.from("restaurant_tables").select("id", { count: "exact", head: true });
  if (tables.error) throw new Error(`tables: ${tables.error.message}`);
  if (!tables.count) {
    check(await db.from("restaurant_tables").insert({ name: "Table 1", seats: 4 }), "tables");
  }

  const { count, error } = await db.from("menu_items").select("id", { count: "exact", head: true });
  if (error) throw new Error(`dishes: ${error.message}`);
  console.log(`Added ${added.length} dishes. The database now has ${count} dishes.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
