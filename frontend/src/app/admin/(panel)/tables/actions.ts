"use server";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { revalidateMenu as revalidateSite } from "@/lib/revalidate";
import { idSchema, tableSchema } from "@/lib/validation";

export async function addTable(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageTables");
  if (!ctx) return denied();
  const parsed = tableSchema.safeParse({ ...Object.fromEntries(formData), isActive: "true" });
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase
    .from("restaurant_tables")
    .insert({ name: parsed.data.name, seats: parsed.data.seats, floor_x: parsed.data.floorX, floor_y: parsed.data.floorY });
  if (error) return dbError(error, "table");

  revalidateSite();
  return ok(`Added ${parsed.data.name}.`);
}

export async function updateTable(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageTables");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = tableSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { data, error } = await ctx.supabase
    .from("restaurant_tables")
    .update({
      name: parsed.data.name,
      seats: parsed.data.seats,
      floor_x: parsed.data.floorX,
      floor_y: parsed.data.floorY,
      is_active: parsed.data.isActive,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "table");
  if (!data.length) return fail("This table no longer exists. Refresh the page.");

  revalidateSite();
  return ok("Saved.");
}
