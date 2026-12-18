"use server";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { revalidateMenu } from "@/lib/revalidate";
import { uniqueSlug } from "@/lib/slug";
import { categorySchema, idSchema } from "@/lib/validation";

const GONE = "This category no longer exists. Refresh the page.";

export async function createCategory(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { data: existing, error: readError } = await ctx.supabase.from("categories").select("slug");
  if (readError) return dbError(readError, "category");

  const { error } = await ctx.supabase.from("categories").insert({
    slug: uniqueSlug(parsed.data.name, existing.map((row) => row.slug)),
    name: parsed.data.name,
    sort_order: parsed.data.sortOrder,
    is_active: parsed.data.isActive,
  });
  if (error) return dbError(error, "category");

  revalidateMenu();
  return ok(`Added ${parsed.data.name}.`);
}

export async function updateCategory(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { data, error } = await ctx.supabase
    .from("categories")
    .update({
      name: parsed.data.name,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "category");
  if (!data.length) return fail(GONE);

  revalidateMenu();
  return ok("Saved.");
}

export async function deleteCategory(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.from("categories").delete().eq("id", id.data);
  if (error?.code === "23503") {
    return fail("Move or delete the dishes in this category first.");
  }
  if (error) return dbError(error, "category");

  revalidateMenu();
  return ok("Deleted.");
}
