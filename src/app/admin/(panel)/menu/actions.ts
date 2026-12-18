"use server";

import { redirect } from "next/navigation";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { deleteMenuPhoto, uploadMenuPhoto } from "@/lib/menu-photos";
import { parsePlateArt, PLATE_DEFAULTS, type PlateKind } from "@/lib/plate-art";
import { revalidateMenu } from "@/lib/revalidate";
import { uniqueSlug } from "@/lib/slug";
import { dishSchema, idSchema, optionSchema } from "@/lib/validation";

const GONE = "This dish no longer exists. Refresh the page.";

/** Keeps the dish's own colours unless the kind of drawing changes. */
function artFor(kind: PlateKind, current: unknown) {
  const art = parsePlateArt(current);
  return art?.kind === kind ? art : { kind, ...PLATE_DEFAULTS[kind] };
}

export async function createDish(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const parsed = dishSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const dish = parsed.data;

  const { data: existing, error: readError } = await ctx.supabase.from("menu_items").select("slug");
  if (readError) return dbError(readError, "dish");

  const { data, error } = await ctx.supabase
    .from("menu_items")
    .insert({
      slug: uniqueSlug(dish.name, existing.map((row) => row.slug)),
      name: dish.name,
      category_id: dish.categoryId,
      description: dish.description,
      price_paise: dish.price,
      diet: dish.diet,
      tag: dish.tag,
      art: artFor(dish.plate, null),
      sort_order: dish.sortOrder,
      is_active: dish.isActive,
    })
    .select("id")
    .single();
  if (error) return dbError(error, "dish");

  revalidateMenu();
  redirect(`/admin/menu/${data.id}`);
}

export async function updateDish(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = dishSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const dish = parsed.data;

  const { data: current } = await ctx.supabase
    .from("menu_items")
    .select("art")
    .eq("id", id.data)
    .maybeSingle();
  if (!current) return fail(GONE);

  const { data, error } = await ctx.supabase
    .from("menu_items")
    .update({
      name: dish.name,
      category_id: dish.categoryId,
      description: dish.description,
      price_paise: dish.price,
      diet: dish.diet,
      tag: dish.tag,
      art: artFor(dish.plate, current.art),
      sort_order: dish.sortOrder,
      is_active: dish.isActive,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "dish");
  if (!data.length) return fail(GONE);

  revalidateMenu();
  return ok("Saved.");
}

export async function setDishSoldOut(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const soldOut = formData.get("soldOut") === "true";

  const { data, error } = await ctx.supabase
    .from("menu_items")
    .update({ is_sold_out: soldOut })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "dish");
  if (!data.length) return fail(GONE);

  revalidateMenu();
  return ok(soldOut ? "Marked sold out." : "Back in stock.");
}

export async function deleteDish(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data, error } = await ctx.supabase
    .from("menu_items")
    .delete()
    .eq("id", id.data)
    .select("photo_path");
  if (error?.code === "23503") {
    return fail("This dish is part of a feast. Remove it from the feast first, or hide the dish.");
  }
  if (error) return dbError(error, "dish");
  if (!data.length) return fail(GONE);

  await deleteMenuPhoto(ctx.supabase, data[0].photo_path);
  revalidateMenu();
  redirect("/admin/menu");
}

export async function uploadDishPhoto(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data: current } = await ctx.supabase
    .from("menu_items")
    .select("photo_path")
    .eq("id", id.data)
    .maybeSingle();
  if (!current) return fail(GONE);

  const uploaded = await uploadMenuPhoto(ctx.supabase, `dishes/${id.data}`, formData.get("photo"));
  if ("error" in uploaded) return fail(uploaded.error);

  const { error } = await ctx.supabase
    .from("menu_items")
    .update({ photo_path: uploaded.path })
    .eq("id", id.data);
  if (error) {
    await deleteMenuPhoto(ctx.supabase, uploaded.path);
    return dbError(error, "dish");
  }

  await deleteMenuPhoto(ctx.supabase, current.photo_path);
  revalidateMenu();
  return ok("Photo saved.");
}

export async function removeDishPhoto(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data: current } = await ctx.supabase
    .from("menu_items")
    .select("photo_path")
    .eq("id", id.data)
    .maybeSingle();
  if (!current) return fail(GONE);

  const { error } = await ctx.supabase
    .from("menu_items")
    .update({ photo_path: null })
    .eq("id", id.data);
  if (error) return dbError(error, "dish");

  await deleteMenuPhoto(ctx.supabase, current.photo_path);
  revalidateMenu();
  return ok("Photo removed.");
}

export async function addOption(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const itemId = idSchema.safeParse(formData.get("itemId"));
  if (!itemId.success) return invalid(itemId.error);
  const parsed = optionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const option = parsed.data;

  const { data: last } = await ctx.supabase
    .from("item_options")
    .select("sort_order")
    .eq("item_id", itemId.data)
    .order("sort_order", { ascending: false })
    .limit(1);

  const { error } = await ctx.supabase.from("item_options").insert({
    item_id: itemId.data,
    kind: option.kind,
    name: option.name,
    price_paise: option.price,
    is_available: option.isAvailable,
    sort_order: (last?.[0]?.sort_order ?? -1) + 1,
  });
  if (error) return dbError(error, "option");

  revalidateMenu();
  return ok(`Added ${option.name}.`);
}

export async function updateOption(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = optionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const option = parsed.data;

  const { data, error } = await ctx.supabase
    .from("item_options")
    .update({
      kind: option.kind,
      name: option.name,
      price_paise: option.price,
      is_available: option.isAvailable,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "option");
  if (!data.length) return fail("This option no longer exists. Refresh the page.");

  revalidateMenu();
  return ok("Saved.");
}

export async function deleteOption(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.from("item_options").delete().eq("id", id.data);
  if (error) return dbError(error, "option");

  revalidateMenu();
  return ok("Removed.");
}
