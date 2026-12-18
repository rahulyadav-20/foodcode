import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { homePathFor } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage() {
  const staff = await requireStaff();
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="font-heading text-2xl font-extrabold">You cannot open this screen</h1>
      <p className="text-muted-foreground">Your role does not include it. Ask the owner.</p>
      <Link href={homePathFor(staff.role)} className={buttonVariants()}>
        Go back
      </Link>
    </div>
  );
}
