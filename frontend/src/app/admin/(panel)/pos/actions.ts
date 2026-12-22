"use server";

import { revalidatePath } from "next/cache";

import { authorize } from "@/lib/auth/session";
import { sendWaitingMessages } from "@/lib/notify/send";
import { isApp, orderError } from "@/lib/orders/status";
import { whatsappLink } from "@/lib/orders/whatsapp";
import { withinRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { mobileSchema, phoneCodeSchema, posOrderSchema } from "@/lib/validation";

export type PosResult =
  | { ok: true; orderId: string; orderNo: number; totalPaise: number; payoutPaise: number | null }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

/** To the kitchen: it cooks, then is paid and handed over. */
export async function placeCounterOrder(input: unknown): Promise<PosResult> {
  return place(input, false);
}

/** A bill with no kitchen ticket: paid now and finished, for drinks and packed food. */
export async function placeBillOnly(input: unknown): Promise<PosResult> {
  return place(input, true);
}

async function place(input: unknown, billOnly: boolean): Promise<PosResult> {
  const ctx = await authorize("manageOrders");
  if (!ctx) return { ok: false, message: orderError("not_allowed") };
  const parsed = posOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Please check the form.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const order = parsed.data;
  if (billOnly && order.kind !== "walk_in" && order.kind !== "phone") {
    return { ok: false, message: "A bill without the kitchen is for walk-in and phone sales." };
  }
  const db = createAdminClient();

  let tableCode: string | null = null;
  if (order.kind === "table") {
    const { data } = await db.from("restaurant_tables").select("code").eq("id", order.tableId!).maybeSingle();
    tableCode = data?.code ?? null;
  }

  // The app has the customer's number, takes the money and allows its own offers.
  const app = isApp(order.kind)
    ? { app: order.kind, app_ref: order.appRef, app_total_paise: order.appTotal, phone: null, discount_paise: 0, coupon: "", points: 0 }
    : null;

  // place_order works out every price itself and checks the staff role again.
  const { data, error } = await db.rpc(billOnly ? "place_bill_only" : "place_order", {
    p_order: {
      idempotency_key: order.key,
      type: order.kind === "table" ? "dine_in" : "takeaway",
      table_code: tableCode,
      name: order.name,
      phone: order.phone,
      note: order.note,
      payment_method: "shop",
      discount_paise: order.discount,
      coupon: order.coupon,
      points: order.points,
      paid: billOnly || order.paid,
      ...app,
    },
    p_lines: order.lines,
    p_staff_id: ctx.staff.id,
  });
  if (error) {
    // Two people typed in the same app order at the same moment.
    const twice = error.message.includes("orders_app_ref_unique");
    return { ok: false, message: orderError(twice ? "app_ref_used" : error.message, error.details) };
  }

  const saved = data as { id: string; order_no: number; total_paise: number; payout_paise?: number | null };
  // The slip came out of the counter's own printer while the internet was down: no second one.
  if (order.kotPrinted && !billOnly) await db.rpc("finish_kot", { p_order_id: saved.id });
  sendWaitingMessages();
  revalidatePath("/admin", "layout");
  return { ok: true, orderId: saved.id, orderNo: saved.order_no, totalPaise: saved.total_paise, payoutPaise: saved.payout_paise ?? null };
}

/** What a coupon would take off, so the right money is asked for. */
export async function quoteCounterCoupon(code: string, subtotalPaise: number, phone: string) {
  const ctx = await authorize("manageOrders");
  if (!ctx) return { ok: false as const, message: orderError("not_allowed") };
  const number = mobileSchema.safeParse(phone);
  const { data, error } = await createAdminClient().rpc("coupon_discount", {
    p_code: code.slice(0, 20),
    p_subtotal: Math.max(0, Math.trunc(subtotalPaise)),
    p_phone: (number.success ? number.data : null) as string,
    p_check_phone: true,
  });
  if (error) return { ok: false as const, message: orderError(error.message, error.details) };
  return { ok: true as const, offPaise: data };
}

export async function pointsFor(phone: string) {
  const ctx = await authorize("manageOrders");
  const number = mobileSchema.safeParse(phone);
  if (!ctx || !number.success) return { ok: false as const, message: "Enter the customer's 10-digit mobile number." };
  const { data, error } = await ctx.supabase
    .from("customers")
    .select("loyalty_transactions(points)")
    .eq("phone", number.data)
    .maybeSingle();
  if (error) return { ok: false as const, message: "The points could not be read." };
  return { ok: true as const, balance: data?.loyalty_transactions.reduce((sum, row) => sum + row.points, 0) ?? 0 };
}

/** Makes a code and the WhatsApp message that takes it to the customer's phone. */
export async function sendPointsCode(phone: string) {
  const ctx = await authorize("manageOrders");
  const number = mobileSchema.safeParse(phone);
  if (!ctx || !number.success) return { ok: false as const, message: "Enter the customer's 10-digit mobile number." };
  if (!(await withinRateLimit(`code:${number.data}`, 5, 600))) {
    return { ok: false as const, message: "Too many codes for this number. Wait a few minutes." };
  }
  const { data, error } = await ctx.supabase.rpc("make_phone_code", { p_phone: number.data });
  if (error) return { ok: false as const, message: "The code could not be made." };
  const text = `Your FOOD CODE points code is ${data}. Tell it to our counter to use your points. It works for 10 minutes.`;
  return { ok: true as const, url: whatsappLink(number.data, text) };
}

export async function confirmPointsCode(phone: string, code: string) {
  const ctx = await authorize("manageOrders");
  const parsed = phoneCodeSchema.safeParse({ phone, code });
  if (!ctx || !parsed.success) return { ok: false as const, message: "Enter the 6 digits." };
  const { data, error } = await ctx.supabase.rpc("check_phone_code", { p_phone: parsed.data.phone, p_code: parsed.data.code });
  if (error || !data) return { ok: false as const, message: "That code is not right, or it has run out." };
  return { ok: true as const };
}
