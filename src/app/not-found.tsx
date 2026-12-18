import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-start gap-4 p-6 py-16">
      <h1 className="font-heading text-3xl font-extrabold">Page not found</h1>
      <p className="text-muted-foreground">This page does not exist, or the entry was deleted.</p>
      <Link href="/" className={buttonVariants()}>
        Go to the home page
      </Link>
    </main>
  );
}
