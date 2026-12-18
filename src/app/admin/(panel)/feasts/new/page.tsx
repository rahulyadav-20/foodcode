import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createFeast } from "../actions";
import { FeastFields } from "../feast-fields";

export const metadata: Metadata = { title: "Add feast" };

export default async function NewFeastPage() {
  await requirePermission("manageMenu");
  const supabase = await createClient();
  const { data: dishes, error } = await supabase.from("menu_items").select("id, name").order("name");
  if (error) throw new Error("Dishes could not be read.");

  return (
    <>
      <Link href="/admin/feasts" className="self-start underline underline-offset-4">
        ← All feasts
      </Link>
      <h1 className="font-heading text-2xl font-extrabold">Add feast</h1>
      {dishes.length === 0 ? (
        <p>
          Add a <Link href="/admin/menu/new" className="underline">dish</Link> first.
        </p>
      ) : (
        <ActionForm action={createFeast} className="flex flex-col gap-4">
          <FeastFields dishes={dishes} />
          <FormMessage />
          <SubmitButton className="self-start">Add feast</SubmitButton>
        </ActionForm>
      )}
    </>
  );
}
