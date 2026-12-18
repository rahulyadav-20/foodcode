"use server";

import { revalidatePath } from "next/cache";

import { denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { orderError, STATUS_LABELS } from "@/lib/orders/status";
import { orderMoveSchema } from "@/lib/validation";

export async function cookOrder(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("viewKitchen");
  if (!ctx) return denied();
  const parsed = orderMoveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, to } = parsed.data;
  if (to !== "preparing" && to !== "ready") return denied();

  const { error } = await ctx.supabase.rpc("change_order_status", { p_order_id: id, p_to: to });
  if (error) return fail(orderError(error.message));

  revalidatePath("/admin", "layout");
  return ok(`Now: ${STATUS_LABELS[to]}.`);
}
