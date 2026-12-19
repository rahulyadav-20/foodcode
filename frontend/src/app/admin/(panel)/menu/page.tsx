import type { Metadata } from "next";
import Link from "next/link";

import { FilterBox, Filterable } from "@/components/admin/filter";
import { SoldOutToggle } from "@/components/admin/sold-out-toggle";
import { Thumb } from "@/components/admin/thumb";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { VegMark } from "@/components/site/veg-mark";
import { requirePermission } from "@/lib/auth/session";
import { priceLabel } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { setDishSoldOut } from "./actions";

export const metadata: Metadata = { title: "Dishes" };

export default async function MenuPage() {
  await requirePermission("manageMenu");
  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, is_active, menu_items(*, item_options(name, kind, price_paise))")
    .order("sort_order")
    .order("name")
    .order("sort_order", { referencedTable: "menu_items" })
    .order("name", { referencedTable: "menu_items" });
  if (error) throw new Error("The menu could not be read.");

  const total = categories.reduce((sum, category) => sum + category.menu_items.length, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">
          Dishes <span className="text-base text-muted-foreground">({total})</span>
        </h1>
        <Link href="/admin/menu/new" className={buttonVariants()}>
          Add dish
        </Link>
      </div>

      {total === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          There are no dishes yet. Add a category, then add your first dish.
        </p>
      ) : null}

      <FilterBox label="Search dishes" names={categories.flatMap((category) => category.menu_items.map((dish) => dish.name))}>
        {categories
          .filter((category) => category.menu_items.length > 0)
          .map((category) => (
            <Filterable key={category.id} names={category.menu_items.map((dish) => dish.name)}>
              <section className="flex flex-col gap-2">
                <h2 className="font-heading text-lg font-semibold">
                  {category.name}
                  {category.is_active ? null : (
                    <Badge variant="outline" className="ml-2">
                      Hidden category
                    </Badge>
                  )}
                </h2>
                <ul className="divide-y rounded-xl border">
                  {category.menu_items.map((dish) => (
                    <Filterable key={dish.id} names={[dish.name]}>
                      <li className="flex flex-wrap items-center gap-3 p-3">
                        <Thumb name={dish.name} photoPath={dish.photo_path} art={dish.art} />
                        <div className="min-w-40 flex-1">
                          <p className="font-semibold">{dish.name}</p>
                          <p className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-semibold">{priceLabel(dish.price_paise, dish.item_options)}</span>
                            <span className="flex items-center gap-1 text-muted-foreground">
                              <span aria-hidden="true" className="contents">
                                <VegMark diet={dish.diet === "veg" ? "veg" : "non_veg"} />
                              </span>
                              {dish.diet === "veg" ? "Veg" : "Non-veg"}
                            </span>
                            {dish.is_sold_out ? <Badge variant="destructive">Sold out</Badge> : null}
                            {dish.is_active ? null : <Badge variant="outline">Hidden</Badge>}
                          </p>
                        </div>
                        <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
                          <SoldOutToggle
                            action={setDishSoldOut}
                            id={dish.id}
                            name={dish.name}
                            soldOut={dish.is_sold_out}
                          />
                          <Link
                            href={`/admin/menu/${dish.id}`}
                            className={buttonVariants({ variant: "secondary", size: "sm" })}
                            aria-label={`Edit ${dish.name}`}
                          >
                            Edit
                          </Link>
                        </div>
                      </li>
                    </Filterable>
                  ))}
                </ul>
              </section>
            </Filterable>
          ))}
      </FilterBox>
    </>
  );
}
