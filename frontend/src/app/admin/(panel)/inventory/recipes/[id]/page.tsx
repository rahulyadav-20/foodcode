import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { UNITS } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import { saveRecipe } from "../../actions";

export const metadata: Metadata = { title: "Recipe" };

export default async function RecipePage({ params }: PageProps<"/admin/inventory/recipes/[id]">) {
  await requirePermission("manageInventory");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [dish, options, ingredients, recipe] = await Promise.all([
    supabase.from("menu_items").select("id, name").eq("id", id.data).maybeSingle(),
    supabase.from("item_options").select("id, name, kind").eq("item_id", id.data).order("kind", { ascending: false }).order("sort_order"),
    supabase.from("ingredients").select("id, name, unit, is_active").order("name"),
    supabase.from("recipes").select("ingredient_id, option_id, quantity").eq("item_id", id.data),
  ]);
  if (dish.error || options.error || ingredients.error || recipe.error) throw new Error("The recipe could not be read.");
  if (!dish.data) notFound();

  const columns = [
    { id: "full", name: options.data.some((o) => o.kind === "size") ? "Full" : "One plate" },
    ...options.data.map((option) => ({ id: option.id, name: option.kind === "addon" ? `Add-on: ${option.name}` : option.name })),
  ];
  const saved = new Map(recipe.data.map((row) => [`${row.ingredient_id}:${row.option_id ?? "full"}`, Number(row.quantity)]));
  const rows = ingredients.data.filter((ingredient) => ingredient.is_active || recipe.data.some((r) => r.ingredient_id === ingredient.id));
  const hasHalf = options.data.some((o) => o.kind === "size" && o.name.toLowerCase() === "half");

  return (
    <>
      <Link href="/admin/inventory/recipes" className="self-start underline underline-offset-4">
        ← All recipes
      </Link>
      <h1 className="font-heading text-2xl font-extrabold">{dish.data.name}</h1>
      <p className="text-sm text-muted-foreground">
        How much one plate needs, in grams, millilitres or pieces. Leave a box empty if the dish does not use it.
        {hasHalf ? " An empty Half uses half of the Full amount." : ""}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center">
          Add your ingredients under{" "}
          <Link href="/admin/inventory" className="underline">
            Stock
          </Link>{" "}
          first.
        </p>
      ) : (
        <ActionForm action={saveRecipe} aria-label="Recipe" className="flex flex-col gap-3">
          <input type="hidden" name="itemId" value={dish.data.id} />
          {/* Keyed here, not on the form, so the "saved" message stays. */}
          <ul key={JSON.stringify(recipe.data)} className="divide-y rounded-xl border">
            {rows.map((ingredient) => (
              <li key={ingredient.id} className="flex flex-wrap items-end gap-3 p-3">
                <span className="min-w-40 flex-1 self-center font-semibold">{ingredient.name}</span>
                {columns.map((column) => (
                  <label key={column.id} className="flex w-32 flex-col gap-1 text-sm">
                    {column.name} ({UNITS[ingredient.unit].small})
                    <Input
                      name={`q:${ingredient.id}:${column.id}`}
                      inputMode="decimal"
                      aria-label={`${ingredient.name}, ${column.name}, in ${UNITS[ingredient.unit].small}`}
                      defaultValue={saved.get(`${ingredient.id}:${column.id}`) ?? ""}
                    />
                  </label>
                ))}
              </li>
            ))}
          </ul>
          <FormMessage />
          <SubmitButton className="self-start">Save recipe</SubmitButton>
        </ActionForm>
      )}
    </>
  );
}
