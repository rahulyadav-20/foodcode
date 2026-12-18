import type { Metadata } from "next";
import Link from "next/link";

import { SoldOutToggle } from "@/components/admin/sold-out-toggle";
import { Thumb } from "@/components/admin/thumb";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { setFeastSoldOut } from "./actions";

export const metadata: Metadata = { title: "Feasts" };

export default async function FeastsPage() {
  await requirePermission("manageMenu");
  const supabase = await createClient();
  const { data: feasts, error } = await supabase
    .from("feasts")
    .select("*, feast_items(quantity, sort_order, menu_items(name, art, is_sold_out))")
    .order("sort_order")
    .order("name")
    .order("sort_order", { referencedTable: "feast_items" });
  if (error) throw new Error("Feasts could not be read.");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">
          Feasts <span className="text-base text-muted-foreground">({feasts.length})</span>
        </h1>
        <Link href="/admin/feasts/new" className={buttonVariants()}>
          Add feast
        </Link>
      </div>

      {feasts.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          There are no feasts yet.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {feasts.map((feast) => {
            const soldOutDishes = feast.feast_items
              .filter((row) => row.menu_items.is_sold_out)
              .map((row) => row.menu_items.name);
            return (
              <li key={feast.id} className="flex flex-wrap items-center gap-3 p-3">
                <Thumb
                  name={feast.name}
                  photoPath={feast.photo_path}
                  art={feast.feast_items[0]?.menu_items.art}
                />
                <div className="min-w-48 flex-1">
                  <p className="font-semibold">{feast.name}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{formatPaise(feast.price_paise)}</span>
                    <span className="text-muted-foreground">{feast.serves}</span>
                    {feast.is_sold_out ? <Badge variant="destructive">Sold out</Badge> : null}
                    {feast.is_active ? null : <Badge variant="outline">Hidden</Badge>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {feast.feast_items
                      .map((row) => `${row.quantity} × ${row.menu_items.name}`)
                      .join(", ")}
                  </p>
                  {soldOutDishes.length ? (
                    <p className="text-sm font-semibold text-destructive">
                      Contains a sold-out dish: {soldOutDishes.join(", ")}
                    </p>
                  ) : null}
                </div>
                <div className="ml-auto flex items-start gap-2">
                  <SoldOutToggle
                    action={setFeastSoldOut}
                    id={feast.id}
                    name={feast.name}
                    soldOut={feast.is_sold_out}
                  />
                  <Link
                    href={`/admin/feasts/${feast.id}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                    aria-label={`Edit ${feast.name}`}
                  >
                    Edit
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
