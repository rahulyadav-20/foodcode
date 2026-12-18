"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { orderError, STATUS_LABELS } from "@/lib/orders/status";
import { revalidateMenu as revalidateSite } from "@/lib/revalidate";
import { idSchema, orderMoveSchema, riderSchema } from "@/lib/validation";

/** The database checks the role and the status rules again. */
function refused(error: { code?: string; message: string }): ActionState {
  const known = orderError(error.message);
  if (known !== orderError("")) return fail(known);
  console.error("An order could not be changed:", error.code, error.message);
  return fail(known);
}

export async function moveOrder(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageOrders");
  if (!ctx) return denied();
  const parsed = orderMoveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, to, reason } = parsed.data;

  // Cancelling an order that took ingredients says what happens to them.
  const stock = formData.get("stock");
  const { error } =
    to === "cancelled" && (stock === "return" || stock === "waste")
      ? await ctx.supabase.rpc("cancel_order", { p_order_id: id, p_reason: reason, p_waste: stock === "waste" })
      : await ctx.supabase.rpc("change_order_status", { p_order_id: id, p_to: to, p_reason: reason || undefined });
  if (error) return refused(error);

  revalidatePath("/admin", "layout");
  return ok(`Now: ${STATUS_LABELS[to]}.`);
}

export async function takePayment(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageOrders");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.rpc("mark_order_paid", { p_order_id: id.data });
  if (error) return refused(error);

  revalidatePath("/admin", "layout");
  return ok("Payment recorded.");
}

export async function assignRider(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageOrders");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = riderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase.rpc("assign_rider", {
    p_order_id: id.data,
    p_name: parsed.data.riderName,
    p_phone: parsed.data.riderPhone,
  });
  if (error) return refused(error);

  revalidatePath("/admin", "layout");
  return ok("Rider saved.");
}

export async function setPaused(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const paused = formData.get("paused") === "true";

  const { error } = await ctx.supabase
    .from("settings")
    .upsert({ key: "ordering_paused", value: paused, is_public: true }, { onConflict: "key" });
  if (error) return dbError(error, "setting");

  revalidateSite();
  return ok(paused ? "Online ordering is paused." : "Online ordering is on.");
}
