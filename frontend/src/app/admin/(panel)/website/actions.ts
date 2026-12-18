"use server";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { revalidateMenu as revalidateSite } from "@/lib/revalidate";
import { idSchema, offerSchema, websiteDetailsSchema } from "@/lib/validation";

const GONE = "This offer no longer exists. Refresh the page.";

export async function saveDetails(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const parsed = websiteDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { address, phone, email, seatingNote, open, close, whatsapp, pincodes, deliveryCharge, bookingMinutes } =
    parsed.data;
  const delivery = pincodes.length ? { pincodes, charge_paise: deliveryCharge } : null;

  const { error } = await ctx.supabase.from("settings").upsert(
    [
      { key: "address", value: address, is_public: true },
      { key: "phone", value: phone, is_public: true },
      { key: "email", value: email, is_public: true },
      { key: "seating_note", value: seatingNote, is_public: true },
      { key: "whatsapp_number", value: whatsapp, is_public: true },
      { key: "delivery", value: delivery, is_public: true },
      { key: "booking_minutes", value: bookingMinutes, is_public: true },
      { key: "opening_hours", value: open ? { open, close } : null, is_public: true },
    ],
    { onConflict: "key" },
  );
  if (error) return dbError(error, "details");

  revalidateSite();
  return ok("Saved. The website now shows these details.");
}

export async function createOffer(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const parsed = offerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase.from("offers").insert({
    title: parsed.data.title,
    body: parsed.data.body,
    sort_order: parsed.data.sortOrder,
    is_active: parsed.data.isActive,
  });
  if (error) return dbError(error, "offer");

  revalidateSite();
  return ok(`Added ${parsed.data.title}.`);
}

export async function updateOffer(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = offerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { data, error } = await ctx.supabase
    .from("offers")
    .update({
      title: parsed.data.title,
      body: parsed.data.body,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "offer");
  if (!data.length) return fail(GONE);

  revalidateSite();
  return ok("Saved.");
}

export async function deleteOffer(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.from("offers").delete().eq("id", id.data);
  if (error) return dbError(error, "offer");

  revalidateSite();
  return ok("Deleted.");
}
