"use server";

import { revalidatePath } from "next/cache";

import { denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { closingSchema } from "@/lib/validation";

export async function closeDay(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageOrders");
  if (!ctx) return denied();
  const parsed = closingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { day, counted, note } = parsed.data;

  const { error } = await ctx.supabase.rpc("close_day", { p_day: day, p_counted: counted, p_note: note });
  if (error) {
    console.error("The day could not be closed:", error.message);
    return fail("The day could not be closed. Check the date.");
  }
  revalidatePath("/admin/closing");
  return ok("Day closed.");
}
