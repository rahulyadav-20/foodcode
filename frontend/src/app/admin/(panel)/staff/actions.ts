"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema, newStaffSchema, passwordSchema, staffUpdateSchema } from "@/lib/validation";

export async function createStaff(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const parsed = newStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { email, password, fullName, role } = parsed.data;

  // There is no public sign-up, so the login is made with the service key.
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) {
    if (error.code === "email_exists") return fail("This email already has a login.");
    console.error("Staff login could not be created:", error.message);
    return fail("The staff account could not be created. Try again.");
  }

  // The staff row is added as the owner, so the database checks it and logs who did it.
  const inserted = await ctx.supabase
    .from("staff")
    .insert({ id: data.user.id, email, full_name: fullName, role });
  if (inserted.error) {
    await admin.auth.admin.deleteUser(data.user.id);
    return dbError(inserted.error, "staff member");
  }

  revalidatePath("/admin/staff");
  return ok(`${fullName} can now sign in.`);
}

export async function updateStaff(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = staffUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { fullName, role, isActive } = parsed.data;

  if (id.data === ctx.staff.id && (role !== "owner" || !isActive)) {
    return fail("You cannot remove your own owner access. Ask another owner.");
  }

  const { data, error } = await ctx.supabase
    .from("staff")
    .update({ full_name: fullName, role, is_active: isActive })
    .eq("id", id.data)
    .select("id");
  if (error) return dbError(error, "staff member");
  if (!data.length) return fail("This staff member no longer exists.");

  revalidatePath("/admin/staff");
  return ok("Saved.");
}

export async function resetStaffPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  // Only staff logins may be changed, never any other account.
  const { data: member } = await ctx.supabase
    .from("staff")
    .select("full_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!member) return fail("This staff member no longer exists.");

  const { error } = await createAdminClient().auth.admin.updateUserById(id.data, {
    password: parsed.data.password,
  });
  if (error) {
    console.error("Password could not be changed:", error.message);
    return fail("The password could not be changed. Try again.");
  }
  return ok(`New password set for ${member.full_name}.`);
}
