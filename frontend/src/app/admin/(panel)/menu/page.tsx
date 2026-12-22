import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FilterBox, Filterable, FilterSection } from "@/components/admin/filter";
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
  const withDishes = categories.filter((category) => category.menu_items.length > 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">
          Dishes <span className="text-base text-muted-foreground">({total})</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/menu/import" className={buttonVariants({ variant: "outline" })}>
            Import a menu
          </Link>
          <Link href="/admin/menu/new" className={buttonVariants()}>
            Add dish
          </Link>
        </div>
      </div>

      {total === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          There are no dishes yet. Add a category, then add your first dish.
        </p>
      ) : null}

      <FilterBox
        label="Search dishes"
        names={categories.flatMap((category) => category.menu_items.map((dish) => dish.name))}
        sections={withDishes.map(({ id, name }) => ({ id, name }))}
      >
        {withDishes.map((category) => (
          <FilterSection key={category.id} id={category.id} names={category.menu_items.map((dish) => dish.name)}>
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
                    <li className="flex items-center gap-2 p-2 sm:gap-3">
                      {/* The dish itself opens its form, so a row stays one line. */}
                      <Link
                        href={`/admin/menu/${dish.id}`}
                        aria-label={`Edit ${dish.name}`}
                        aria-describedby={`about-${dish.id}`}
                        className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg hover:bg-muted sm:gap-3"
                      >
                        <Thumb name={dish.name} photoPath={dish.photo_path} art={dish.art} size={44} />
                        <span className="min-w-0 flex-1">
                          <span className="block leading-snug font-semibold">{dish.name}</span>
                          <span id={`about-${dish.id}`} className="flex flex-wrap items-center gap-x-2 text-sm">
                            <span aria-hidden="true" className="contents">
                              <VegMark diet={dish.diet === "veg" ? "veg" : "non_veg"} />
                            </span>
                            <span className="sr-only">{dish.diet === "veg" ? "Veg" : "Non-veg"}</span>
                            <span className="font-semibold">{priceLabel(dish.price_paise, dish.item_options)}</span>
                            {dish.is_sold_out ? <Badge variant="destructive">Sold out</Badge> : null}
                            {dish.is_active ? null : <Badge variant="outline">Hidden</Badge>}
                          </span>
                        </span>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground max-sm:hidden" />
                      </Link>
                      <SoldOutToggle compact action={setDishSoldOut} id={dish.id} name={dish.name} soldOut={dish.is_sold_out} />
                    </li>
                  </Filterable>
                ))}
              </ul>
            </section>
          </FilterSection>
        ))}
      </FilterBox>
    </>
  );
}
