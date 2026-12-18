"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { expenseSchema, idSchema } from "@/lib/validation";

export async function addExpense(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageExpenses");
  if (!ctx) return denied();
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { key, spentOn, category, amount, note } = parsed.data;

  const { error } = await ctx.supabase
    .from("expenses")
    .insert({ idempotency_key: key, spent_on: spentOn, category, amount_paise: amount, note });
  // The same key again is a double tap: it is already saved.
  if (error && error.code !== "23505") return dbError(error, "expense");
  revalidatePath("/admin", "layout");
  return ok("Expense added.");
}

export async function removeExpense(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageExpenses");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const { error } = await ctx.supabase.from("expenses").delete().eq("id", id.data);
  if (error) return dbError(error, "expense");
  revalidatePath("/admin", "layout");
  return ok("Removed.");
}
