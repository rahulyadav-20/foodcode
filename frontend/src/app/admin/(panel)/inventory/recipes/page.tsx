import type { Metadata } from "next";
import Link from "next/link";

import { INVENTORY_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Recipes" };

export default async function RecipesPage() {
  await requirePermission("manageInventory");
  const supabase = await createClient();
  const [menu, recipes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, menu_items(id, name)")
      .order("sort_order")
      .order("name")
      .order("sort_order", { referencedTable: "menu_items" }),
    supabase.from("recipes").select("item_id"),
  ]);
  if (menu.error || recipes.error) throw new Error("The recipes could not be read.");
  const done = new Set(recipes.data.map((row) => row.item_id));
  const total = menu.data.reduce((sum, category) => sum + category.menu_items.length, 0);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Recipes</h1>
      <SubNav label="Inventory" links={INVENTORY_LINKS} current="/admin/inventory/recipes" />
      <p className="text-sm text-muted-foreground">
        Say what each dish needs. Stock goes down by that much when an order is accepted. {done.size} of {total} dishes have
        a recipe.
      </p>
      {menu.data
        .filter((category) => category.menu_items.length)
        .map((category) => (
          <section key={category.id} className="flex flex-col gap-2">
            <h2 className="font-heading text-lg font-semibold">{category.name}</h2>
            <ul className="divide-y rounded-xl border">
              {category.menu_items.map((dish) => (
                <li key={dish.id}>
                  <Link href={`/admin/inventory/recipes/${dish.id}`} className="flex min-h-12 items-center justify-between gap-3 px-3 hover:bg-muted">
                    <span className="font-semibold">{dish.name}</span>
                    {done.has(dish.id) ? <Badge>Recipe added</Badge> : <Badge variant="outline">No recipe</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </>
  );
}
