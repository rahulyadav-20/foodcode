import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = {
  robots: { index: false },
};

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 p-6">
      <h1 className="font-heading text-4xl font-extrabold">FOODCODE Kitchen &amp; Bar</h1>
      <p className="text-muted-foreground">
        The customer website is not built yet. It comes in Phase 2 and will use the menu that
        staff manage here.
      </p>
      <Link href="/admin" className={buttonVariants()}>
        Staff sign in
      </Link>
    </main>
  );
}
