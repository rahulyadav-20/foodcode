import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { PhotoManager } from "@/components/admin/photo-manager";
import { SoldOutToggle } from "@/components/admin/sold-out-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import {
  deleteDish,
  removeDishPhoto,
  setDishSoldOut,
  updateDish,
  uploadDishPhoto,
} from "../actions";
import { DishFields } from "../dish-fields";
import { OptionForms } from "./option-forms";

export const metadata: Metadata = { title: "Edit dish" };

export default async function EditDishPage({ params }: PageProps<"/admin/menu/[id]">) {
  await requirePermission("manageMenu");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [dish, categories, options] = await Promise.all([
    supabase.from("menu_items").select("*").eq("id", id.data).maybeSingle(),
    supabase.from("categories").select("id, name").order("sort_order").order("name"),
    supabase
      .from("item_options")
      .select("*")
      .eq("item_id", id.data)
      .order("kind", { ascending: false })
      .order("sort_order"),
  ]);
  if (dish.error || categories.error || options.error) {
    throw new Error("The dish could not be read.");
  }
  if (!dish.data) notFound();
  const item = dish.data;

  return (
    <>
      <Link href="/admin/menu" className="self-start underline underline-offset-4">
        ← All dishes
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">
          {item.name}
          {item.is_sold_out ? (
            <Badge variant="destructive" className="ml-2">
              Sold out
            </Badge>
          ) : null}
        </h1>
        <SoldOutToggle
          action={setDishSoldOut}
          id={item.id}
          name={item.name}
          soldOut={item.is_sold_out}
        />
      </div>

      <Card>
        <CardContent>
          <ActionForm action={updateDish} className="flex flex-col gap-4" aria-label="Dish details">
            <input type="hidden" name="id" value={item.id} />
            <DishFields key={item.updated_at} categories={categories.data} dish={item} />
            <FormMessage />
            <SubmitButton className="self-start">Save dish</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <PhotoManager
        id={item.id}
        name={item.name}
        photoPath={item.photo_path}
        art={item.art}
        uploadAction={uploadDishPhoto}
        removeAction={removeDishPhoto}
      />

      <OptionForms itemId={item.id} options={options.data} />

      <div className="flex flex-col items-start gap-2">
        <ConfirmAction
          action={deleteDish}
          fields={{ id: item.id }}
          label="Delete dish"
          title={`Delete ${item.name}?`}
          description="Its sizes, add-ons and photo are deleted too. To take it off the menu for a while, untick “Show on the menu” instead."
        />
      </div>
    </>
  );
}
