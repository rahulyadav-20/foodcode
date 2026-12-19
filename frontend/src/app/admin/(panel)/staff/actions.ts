"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import type { Role } from "@/lib/auth/roles";
import { authorize } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  GMAIL_ONLY,
  idSchema,
  isGmail,
  newStaffSchema,
  passwordSchema,
  staffAccessSchema,
  staffDetailsSchema,
} from "@/lib/validation";

/** A repeated mobile number or email needs its own words. */
function staffError(error: { code?: string; message: string }) {
  if (error.code !== "23505") return dbError(error, "staff member");
  const what = error.message.includes("staff_phone") ? "mobile number" : "email";
  return fail(`Another staff member already has this ${what}.`);
}

export async function createStaff(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const parsed = newStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { email, phone, password, fullName, role } = parsed.data;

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
    .insert({ id: data.user.id, email, phone, full_name: fullName, role });
  if (inserted.error) {
    await admin.auth.admin.deleteUser(data.user.id);
    return staffError(inserted.error);
  }

  revalidatePath("/admin/staff");
  return ok(`${fullName} can now sign in.`);
}

export async function updateStaff(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageStaff");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const form = Object.fromEntries(formData);
  const details = staffDetailsSchema.safeParse(form);
  if (!details.success) return invalid(details.error);
  const { fullName, email, phone } = details.data;

  // Your own role and access stay as they are, whatever the form sends.
  let access: { role?: Role; is_active?: boolean } = {};
  if (id.data !== ctx.staff.id) {
    const rights = staffAccessSchema.safeParse(form);
    if (!rights.success) return invalid(rights.error);
    access = { role: rights.data.role, is_active: rights.data.isActive };
  }

  const { data: before } = await ctx.supabase
    .from("staff")
    .select("email")
    .eq("id", id.data)
    .maybeSingle();
  if (!before) return fail("This staff member no longer exists.");
  const newEmail = email !== before.email.toLowerCase();
  if (newEmail && !isGmail(email)) return fail(GMAIL_ONLY);

  const { data, error } = await ctx.supabase
    .from("staff")
    .update({ full_name: fullName, email, phone, ...access })
    .eq("id", id.data)
    .select("id");
  if (error) return staffError(error);
  if (!data.length) return fail("This staff member no longer exists.");

  if (newEmail) {
    // The staff row has the new address first, so the database lets the login follow.
    const moved = await createAdminClient().auth.admin.updateUserById(id.data, {
      email,
      email_confirm: true,
    });
    if (moved.error) {
      await ctx.supabase.from("staff").update({ email: before.email }).eq("id", id.data);
      revalidatePath("/admin/staff");
      if (moved.error.code === "email_exists") return fail("This email already has a login.");
      console.error("Email could not be changed:", moved.error.message);
      return fail("The email could not be changed. Try again.");
    }
  }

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
