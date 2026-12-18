import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createDish } from "../actions";
import { DishFields } from "../dish-fields";

export const metadata: Metadata = { title: "Add dish" };

export default async function NewDishPage() {
  await requirePermission("manageMenu");
  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Categories could not be read.");

  return (
    <>
      <Link href="/admin/menu" className="self-start underline underline-offset-4">
        ← All dishes
      </Link>
      <h1 className="font-heading text-2xl font-extrabold">Add dish</h1>
      {categories.length === 0 ? (
        <p>
          Add a <Link href="/admin/categories" className="underline">category</Link> first.
        </p>
      ) : (
        <ActionForm action={createDish} className="flex flex-col gap-4">
          <DishFields categories={categories} />
          <p className="text-sm text-muted-foreground">
            You can add a photo, sizes and add-ons after saving.
          </p>
          <FormMessage />
          <SubmitButton className="self-start">Add dish</SubmitButton>
        </ActionForm>
      )}
    </>
  );
}
