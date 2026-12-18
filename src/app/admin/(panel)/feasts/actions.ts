"use server";

import { redirect } from "next/navigation";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { deleteMenuPhoto, uploadMenuPhoto } from "@/lib/menu-photos";
import { revalidateMenu } from "@/lib/revalidate";
import { uniqueSlug } from "@/lib/slug";
import { feastSchema, idSchema } from "@/lib/validation";

const GONE = "This feast no longer exists. Refresh the page.";

function parseFeast(formData: FormData) {
  const quantities = formData.getAll("quantity");
  const items = formData
    .getAll("itemId")
    .map((itemId, i) => ({ item_id: itemId, quantity: quantities[i] }))
    // Rows left on "Choose a dish" are ignored.
    .filter((row) => row.item_id !== "");
  return feastSchema.safeParse({ ...Object.fromEntries(formData), items });
}

function feastRow(feast: ReturnType<typeof feastSchema.parse>) {
  return {
    name: feast.name,
    serves: feast.serves,
    includes: feast.includes,
    price_paise: feast.price,
    tag: feast.tag,
    sort_order: feast.sortOrder,
    is_active: feast.isActive,
    is_sold_out: feast.isSoldOut,
  };
}

export async function createFeast(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const parsed = parseFeast(formData);
  if (!parsed.success) return invalid(parsed.error);

  const { data: existing, error: readError } = await ctx.supabase.from("feasts").select("slug");
  if (readError) return dbError(readError, "feast");

  const { data: id, error } = await ctx.supabase.rpc("save_feast", {
    p_feast: {
      ...feastRow(parsed.data),
      slug: uniqueSlug(parsed.data.name, existing.map((row) => row.slug)),
    },
    p_items: parsed.data.items,
  });
  if (error) return dbError(error, "feast");

  revalidateMenu();
  redirect(`/admin/feasts/${id}`);
}

export async function updateFeast(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = parseFeast(formData);
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase.rpc("save_feast", {
    p_id: id.data,
    p_feast: feastRow(parsed.data),
    p_items: parsed.data.items,
  });
  if (error?.code === "P0002") return fail(GONE);
  if (error) return dbError(error, "feast");

  revalidateMenu();
  return ok("Saved.");
}

export async function setFeastSoldOut(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const soldOut = formData.get("soldOut") === "true";

  const { data, error } = await ctx.supabase
    .from("feasts")
    .update({ is_sold_out: soldOut })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "feast");
  if (!data.length) return fail(GONE);

  revalidateMenu();
  return ok(soldOut ? "Marked sold out." : "Back in stock.");
}

export async function deleteFeast(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data, error } = await ctx.supabase
    .from("feasts")
    .delete()
    .eq("id", id.data)
    .select("photo_path");
  if (error) return dbError(error, "feast");
  if (!data.length) return fail(GONE);

  await deleteMenuPhoto(ctx.supabase, data[0].photo_path);
  revalidateMenu();
  redirect("/admin/feasts");
}

export async function uploadFeastPhoto(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data: current } = await ctx.supabase
    .from("feasts")
    .select("photo_path")
    .eq("id", id.data)
    .maybeSingle();
  if (!current) return fail(GONE);

  const uploaded = await uploadMenuPhoto(ctx.supabase, `feasts/${id.data}`, formData.get("photo"));
  if ("error" in uploaded) return fail(uploaded.error);

  const { error } = await ctx.supabase
    .from("feasts")
    .update({ photo_path: uploaded.path })
    .eq("id", id.data);
  if (error) {
    await deleteMenuPhoto(ctx.supabase, uploaded.path);
    return dbError(error, "feast");
  }

  await deleteMenuPhoto(ctx.supabase, current.photo_path);
  revalidateMenu();
  return ok("Photo saved.");
}

export async function removeFeastPhoto(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageMenu");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { data: current } = await ctx.supabase
    .from("feasts")
    .select("photo_path")
    .eq("id", id.data)
    .maybeSingle();
  if (!current) return fail(GONE);

  const { error } = await ctx.supabase.from("feasts").update({ photo_path: null }).eq("id", id.data);
  if (error) return dbError(error, "feast");

  await deleteMenuPhoto(ctx.supabase, current.photo_path);
  revalidateMenu();
  return ok("Photo removed.");
}
