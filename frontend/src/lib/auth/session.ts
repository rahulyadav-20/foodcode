import "server-only";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";

import { forgetSite } from "@/lib/site/remember";
import { createClient } from "@/lib/supabase/server";
import { can, type Permission, type Role } from "./roles";

export type CurrentStaff = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
};

/** The signed-in, active staff member, or null. Checked once per request. */
export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const supabase = await createClient();
  // The sign-in is signed by Supabase and checked here, without asking it. The
  // staff row is still read each time, so a login switched off stops at once.
  const id = (await supabase.auth.getClaims()).data?.claims.sub;
  if (!id) return null;

  const { data } = await supabase
    .from("staff")
    .select("id, email, full_name, role, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!data?.is_active) return null;

  return { id: data.id, email: data.email, fullName: data.full_name, role: data.role };
});

/** For pages: sends visitors who are not staff to the login screen. */
export async function requireStaff(): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");
  return staff;
}

/** For pages: every page checks for itself, because layouts do not re-run. */
export async function requirePermission(permission: Permission): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!can(staff.role, permission)) redirect("/admin/no-access");
  return staff;
}

/** For server actions: returns null instead of redirecting. */
export async function authorize(permission: Permission) {
  const staff = await getCurrentStaff();
  if (!staff || !can(staff.role, permission)) return null;
  // Whatever they are about to change, visitors are to see it: forgotten now,
  // and again when done, in case a visit in between read the old answer.
  forgetSite();
  after(forgetSite);
  return { staff, supabase: await createClient() };
}
