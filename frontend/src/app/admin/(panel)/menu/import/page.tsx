import type { Metadata } from "next";
import Link from "next/link";

import { requirePermission } from "@/lib/auth/session";
import { menuReadingConfigured } from "@/lib/menu-ai";
import { createClient } from "@/lib/supabase/server";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import a menu" };
// Reading a photo can take most of a minute.
export const maxDuration = 60;

export default async function ImportMenuPage() {
  await requirePermission("manageMenu");
  const categories = await (await createClient()).from("categories").select("name").order("sort_order");
  if (categories.error) throw new Error("The menu could not be read.");

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/menu" className="underline underline-offset-4">
          ← Dishes
        </Link>
        <h1 className="font-heading text-2xl font-extrabold">Import a menu</h1>
      </div>
      <p className="text-muted-foreground">
        Send a photo, a PDF or a spreadsheet of your menu. You see the list first and change anything before it is added. Dishes
        already on your menu are never changed.
      </p>
      <ImportForm photoReading={menuReadingConfigured()} sections={categories.data.map((row) => row.name)} />
    </>
  );
}
