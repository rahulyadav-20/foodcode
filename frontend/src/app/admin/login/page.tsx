import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ArtIcon } from "@/components/admin/art-icon";
import { TextField } from "@/components/admin/fields";
import { homePathFor } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { signIn } from "./actions";
import { ForgetOffline } from "./forget-offline";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

async function RedirectIfSignedIn() {
  const staff = await getCurrentStaff();
  if (staff) redirect(homePathFor(staff.role));
  return null;
}

export default function LoginPage() {
  return (
    <div className="admin-shell flex items-center justify-center p-4">
      <main className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border bg-card p-6 shadow-xl">
        <Suspense fallback={null}>
          <RedirectIfSignedIn />
        </Suspense>
        <ForgetOffline />
        <div className="flex flex-col items-center gap-1 text-center">
          <ArtIcon art="house" size={128} />
          <p className="font-heading text-xl font-extrabold">FOOD CODE</p>
          <h1 className="text-2xl font-bold">Staff sign in</h1>
          <p className="text-sm text-muted-foreground">
            Only the owner can create staff accounts.
          </p>
        </div>
        <ActionForm action={signIn} className="flex flex-col gap-4">
          <TextField label="Gmail or mobile number" name="login" autoComplete="username" required />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          <FormMessage />
          <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
        </ActionForm>
      </main>
    </div>
  );
}
