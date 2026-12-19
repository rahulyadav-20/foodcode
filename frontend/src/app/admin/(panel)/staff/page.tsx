import type { Metadata } from "next";
import { Fragment } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isGmail } from "@/lib/validation";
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
      <p className="text-sm text-muted-foreground">
        Only an owner can add accounts, change roles, or change what someone signs in with. Staff sign
        in with their Gmail or mobile number, and their password.
      </p>

      <ul className="divide-y rounded-xl border">
        {members.map((member) => (
          <li key={member.id} className="flex flex-col gap-3 p-3" data-staff={member.email}>
            <p className="text-sm text-muted-foreground">
              {member.email}
              {member.phone ? ` · ${member.phone.slice(3)}` : " · no mobile number"}
              {member.id === me.id ? " (you)" : ""}
              {member.is_active ? "" : " · access turned off"}
            </p>
            {isGmail(member.email) ? null : (
              <p className="text-sm font-semibold text-destructive">
                This is not a Gmail address. Type the Gmail below and press Save.
              </p>
            )}
            <ActionForm
              action={updateStaff}
              className="grid gap-3 sm:grid-cols-2 sm:items-start xl:grid-cols-4"
            >
              <input type="hidden" name="id" value={member.id} />
              <Fragment key={member.updated_at}>
                <TextField label="Name" name="fullName" defaultValue={member.full_name} required />
                <TextField label="Gmail" name="email" type="email" defaultValue={member.email} required />
                <TextField
                  label="Mobile number"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  defaultValue={member.phone?.slice(3) ?? ""}
                />
                {member.id === me.id ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-sm font-medium">Your role</p>
                    <p className="font-semibold">{ROLE_LABELS[member.role]}</p>
                    <p className="text-sm text-muted-foreground">Cannot be changed here.</p>
                  </div>
                ) : (
                  <>
                    <SelectField label="Role" name="role" defaultValue={member.role}>
                      {roleOptions}
                    </SelectField>
                    <CheckboxField label="Can sign in" name="isActive" defaultChecked={member.is_active} />
                  </>
                )}
              </Fragment>
              <SubmitButton size="sm" className="justify-self-start self-center">
                Save
              </SubmitButton>
              <FormMessage className="col-span-full" />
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
            <TextField
              label="Gmail"
              name="email"
              type="email"
              autoComplete="off"
              placeholder="name@gmail.com"
              required
            />
            <TextField
              label="Mobile number"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="off"
              hint="10 digits. They can sign in with this too."
              required
            />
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
