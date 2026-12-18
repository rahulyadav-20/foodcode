import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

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
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("staff")
    .select("id, email, full_name, role, is_active")
    .eq("id", user.id)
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
  return { staff, supabase: await createClient() };
}
