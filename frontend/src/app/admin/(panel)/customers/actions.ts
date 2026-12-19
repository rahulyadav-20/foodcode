"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { customerSchema } from "@/lib/validation";

export async function saveCustomer(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageCustomers");
  if (!ctx) return denied();
  const parsed = customerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, allergies, notes } = parsed.data;

  const { data: customer } = await ctx.supabase.from("customers").select("phone").eq("id", id).maybeSingle();
  if (!customer) return fail("This customer no longer exists.");
  const { error } = await ctx.supabase.rpc("save_customer_notes", {
    p_phone: customer.phone,
    p_allergies: allergies,
    p_notes: notes,
  });
  if (error) return dbError(error, "customer");

  revalidatePath("/admin/customers");
  return ok("Saved.");
}
