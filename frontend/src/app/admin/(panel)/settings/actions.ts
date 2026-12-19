"use server";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { revalidateMenu as revalidateSite } from "@/lib/revalidate";
import type { Json } from "@/lib/supabase/database.types";
import { alertSettingsSchema, appRatesSchema, billSettingsSchema, deliverySettingsSchema, upiSettingsSchema } from "@/lib/validation";

type Row = { key: string; value: Json; is_public: boolean };

async function save(rows: Row[], message: string): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const { error } = await ctx.supabase.from("settings").upsert(rows, { onConflict: "key" });
  // The database lets only the owner change where UPI money goes.
  if (error) return error.message === "not_allowed" ? denied() : dbError(error, "setting");
  revalidateSite();
  return ok(message);
}

export async function saveUpi(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const parsed = upiSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { vpa, payee } = parsed.data;
  return save(
    [
      { key: "upi_vpa", value: vpa || null, is_public: true },
      { key: "upi_payee_name", value: payee || null, is_public: true },
    ],
    vpa ? "Saved. Customers can now pay by UPI." : "Saved. UPI payment is off.",
  );
}

export async function saveBills(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = billSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { gstin, fssai, gstRate, gstIncluded, printerWidth } = parsed.data;
  return save(
    [
      { key: "gstin", value: gstin || null, is_public: true },
      { key: "fssai_number", value: fssai || null, is_public: true },
      { key: "gst", value: { rate_percent: gstRate, prices_include_gst: gstIncluded }, is_public: true },
      { key: "printer_width_mm", value: Number(printerWidth), is_public: false },
    ],
    "Saved. New orders and bills use these.",
  );
}

export async function saveDelivery(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = deliverySettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { location, pincodes, radius, charge, minOrder, website, whatsapp, cash } = parsed.data;
  return save(
    [
      {
        key: "delivery",
        value: { ...location, pincodes, radius_km: radius, charge_paise: charge, min_paise: minOrder, website, whatsapp, cash },
        is_public: true,
      },
    ],
    location || pincodes.length ? "Saved. Delivery is set up." : "Saved. Delivery is off.",
  );
}

export async function saveAppRates(_: ActionState, formData: FormData): Promise<ActionState> {
  const fields = Object.fromEntries(formData);
  const app = (name: string) => ({
    commission: fields[`${name}Commission`],
    on: fields[`${name}On`],
    paymentFee: fields[`${name}Fee`],
  });
  const parsed = appRatesSchema.safeParse({
    gst: fields.gst,
    feeTax: fields.feeTax,
    tds: fields.tds,
    swiggy: app("swiggy"),
    zomato: app("zomato"),
    toing: app("toing"),
  });
  // The marked message says which box of which app is wrong.
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the form.");
  const { gst, feeTax, tds, swiggy, zomato, toing } = parsed.data;
  return save(
    [{ key: "app_rates", value: { gst, fee_tax: feeTax, tds, swiggy, zomato, toing }, is_public: false }],
    "Saved. New app orders are worked out with these.",
  );
}

export async function saveAlerts(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = alertSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  return save(
    [
      { key: "alerts_enabled", value: parsed.data.enabled, is_public: false },
      { key: "alert_numbers", value: parsed.data.numbers, is_public: false },
    ],
    "Saved.",
  );
}
