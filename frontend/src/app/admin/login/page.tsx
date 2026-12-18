import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/fields";
import { homePathFor } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

async function RedirectIfSignedIn() {
  const staff = await getCurrentStaff();
  if (staff) redirect(homePathFor(staff.role));
  return null;
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="flex flex-col gap-1">
        <p className="font-heading text-xl font-extrabold">FOOD CODE</p>
        <h1 className="text-2xl font-bold">Staff sign in</h1>
        <p className="text-sm text-muted-foreground">
          Only the owner can create staff accounts.
        </p>
      </div>
      <ActionForm action={signIn} className="flex flex-col gap-4">
        <TextField label="Email" name="email" type="email" autoComplete="username" required />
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
  );
}
