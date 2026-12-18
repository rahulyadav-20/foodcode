import type { Metadata } from "next";
import { Fragment } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createStaff, resetStaffPassword, updateStaff } from "./actions";

export const metadata: Metadata = { title: "Staff" };

const roleOptions = ROLES.map((role) => (
  <option key={role} value={role}>
    {ROLE_LABELS[role]}
  </option>
));

export default async function StaffPage() {
  const me = await requirePermission("manageStaff");
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("staff")
    .select("*")
    .order("is_active", { ascending: false })
    .order("full_name");
  if (error) throw new Error("Staff could not be read.");

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Staff</h1>

      <ul className="divide-y rounded-xl border">
        {members.map((member) => (
          <li key={member.id} className="flex flex-col gap-3 p-3" data-staff={member.email}>
            <p className="text-sm text-muted-foreground">
              {member.email}
              {member.id === me.id ? " (you)" : ""}
              {member.is_active ? "" : " · access turned off"}
            </p>
            <ActionForm
              action={updateStaff}
              className="grid gap-3 sm:grid-cols-[2fr_1fr_auto_auto] sm:items-end"
            >
              <input type="hidden" name="id" value={member.id} />
              <Fragment key={member.updated_at}>
                <TextField label="Name" name="fullName" defaultValue={member.full_name} required />
                <SelectField label="Role" name="role" defaultValue={member.role}>
                  {roleOptions}
                </SelectField>
                <CheckboxField label="Can sign in" name="isActive" defaultChecked={member.is_active} />
              </Fragment>
              <SubmitButton size="sm">Save</SubmitButton>
              <FormMessage className="sm:col-span-4" />
            </ActionForm>
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
                Set a new password
              </summary>
              <ActionForm
                action={resetStaffPassword}
                resetOnSuccess
                className="flex flex-wrap items-end gap-3 pt-2"
              >
                <input type="hidden" name="id" value={member.id} />
                <TextField
                  label={`New password for ${member.full_name}`}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                />
                <SubmitButton size="sm">Set password</SubmitButton>
                <FormMessage className="w-full" />
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>

      <Card>
        <CardHeader>
          <CardTitle>Add staff member</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm
            action={createStaff}
            resetOnSuccess
            className="grid gap-3 sm:grid-cols-2"
            aria-label="Add staff member"
          >
            <TextField label="Full name" name="fullName" maxLength={80} required />
            <TextField label="Email" name="email" type="email" autoComplete="off" required />
            <SelectField label="Role" name="role" defaultValue="cashier">
              {roleOptions}
            </SelectField>
            <TextField
              label="Temporary password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              hint="At least 10 characters. Give it to them in person."
              required
            />
            <FormMessage className="sm:col-span-2" />
            <SubmitButton className="justify-self-start" pendingText="Creating…">
              Create account
            </SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
