"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { personalise } from "@/lib/audience";
import { authorize } from "@/lib/auth/session";
import { discountFrom, discountText } from "@/lib/discount";
import { whatsappLink } from "@/lib/orders/whatsapp";
import { requestOrigin } from "@/lib/request";
import { campaignSchema, couponSchema, discountSchema, idSchema, loyaltySchema } from "@/lib/validation";

const refresh = () => revalidatePath("/admin", "layout");

export async function saveDiscount(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const parsed = discountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { enabled, percent, maxOff, minOrder } = parsed.data;
  const value = { enabled, percent, max_paise: maxOff, min_paise: minOrder };

  const { error } = await ctx.supabase.from("settings").upsert({ key: "discount", value, is_public: true }, { onConflict: "key" });
  if (error) return dbError(error, "discount");

  // The home page, the menu and the counter all show it.
  revalidatePath("/", "layout");
  return ok(enabled ? `Saved. It is on: ${discountText(discountFrom(value))}.` : "Saved. The discount is off.");
}

export async function addCoupon(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const parsed = couponSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const c = parsed.data;

  const { error } = await ctx.supabase.from("coupons").insert({
    code: c.code,
    kind: c.kind,
    value: c.value,
    min_order_paise: c.minOrder,
    max_off_paise: c.kind === "percent" && c.maxOff ? c.maxOff : null,
    starts_on: c.startsOn,
    ends_on: c.endsOn,
    max_uses: c.maxUses,
    once_per_phone: c.oncePerPhone,
  });
  if (error?.code === "23505") return fail("This code already exists.");
  if (error) return dbError(error, "coupon");
  refresh();
  return ok(`Coupon ${c.code} added.`);
}

export async function setCouponActive(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const active = formData.get("active") === "true";
  const { error } = await ctx.supabase.from("coupons").update({ is_active: active }).eq("id", id.data);
  if (error) return dbError(error, "coupon");
  refresh();
  return ok(active ? "Coupon is on." : "Coupon is off.");
}

export async function saveLoyalty(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const parsed = loyaltySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { enabled, pointsPer100, pointValue, minPoints } = parsed.data;

  const { error } = await ctx.supabase.from("settings").upsert(
    {
      key: "loyalty",
      value: { enabled, points_per_100: pointsPer100, paise_per_point: pointValue, min_points: minPoints },
      is_public: false,
    },
    { onConflict: "key" },
  );
  if (error) return dbError(error, "setting");
  refresh();
  return ok("Saved.");
}

export async function addCampaign(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const parsed = campaignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await ctx.supabase.from("campaigns").insert(parsed.data);
  if (error) return dbError(error, "campaign");
  refresh();
  return ok("Campaign saved. Send it to each person below.");
}

export type SendResult = { ok: true; url: string } | { ok: false; message: string };

/** Permission is checked again at the moment of sending. Staff still press Send in WhatsApp. */
export async function sendCampaign(campaignId: string, customerId: string): Promise<SendResult> {
  const ctx = await authorize("manageGrowth");
  const ids = [idSchema.safeParse(campaignId), idSchema.safeParse(customerId)];
  if (!ctx || ids.some((id) => !id.success)) return { ok: false, message: "You do not have permission to do this." };

  const { data, error } = await ctx.supabase.rpc("send_campaign_to", {
    p_campaign_id: campaignId,
    p_customer_id: customerId,
  });
  if (error) {
    return {
      ok: false,
      message: error.message === "no_permission" ? "This person has not agreed to offers." : "It could not be prepared.",
    };
  }
  const to = data as { phone: string; message: string; token: string };
  // {name} in the message becomes this person's first name.
  const person = await ctx.supabase.from("customers").select("name").eq("id", customerId).maybeSingle();
  const text = personalise(to.message, person.data?.name);
  refresh();
  return { ok: true, url: whatsappLink(to.phone, `${text}\n\nStop these offers: ${await requestOrigin()}/stop/${to.token}`) };
}

export async function stopOffers(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const { error } = await ctx.supabase
    .from("customers")
    .update({ marketing_ok: false, stopped_at: new Date().toISOString() })
    .eq("id", id.data);
  if (error) return dbError(error, "customer");
  refresh();
  return ok("No more offers will go to this person.");
}
