import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { PhotoManager } from "@/components/admin/photo-manager";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import { deleteFeast, removeFeastPhoto, updateFeast, uploadFeastPhoto } from "../actions";
import { FeastFields } from "../feast-fields";

export const metadata: Metadata = { title: "Edit feast" };

export default async function EditFeastPage({ params }: PageProps<"/admin/feasts/[id]">) {
  await requirePermission("manageMenu");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [feast, dishes] = await Promise.all([
    supabase
      .from("feasts")
      .select("*, feast_items(item_id, quantity, sort_order, menu_items(art))")
      .eq("id", id.data)
      .order("sort_order", { referencedTable: "feast_items" })
      .maybeSingle(),
    supabase.from("menu_items").select("id, name").order("name"),
  ]);
  if (feast.error || dishes.error) throw new Error("The feast could not be read.");
  if (!feast.data) notFound();
  const { feast_items: items, ...details } = feast.data;

  return (
    <>
      <Link href="/admin/feasts" className="self-start underline underline-offset-4">
        ← All feasts
      </Link>
      <h1 className="font-heading text-2xl font-extrabold">{details.name}</h1>

      <Card>
        <CardContent>
          <ActionForm action={updateFeast} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={details.id} />
            <FeastFields
              key={details.updated_at}
              dishes={dishes.data}
              feast={details}
              rows={items.map((row) => ({ itemId: row.item_id, quantity: row.quantity }))}
            />
            <FormMessage />
            <SubmitButton className="self-start">Save feast</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <PhotoManager
        id={details.id}
        name={details.name}
        photoPath={details.photo_path}
        art={items[0]?.menu_items.art}
        uploadAction={uploadFeastPhoto}
        removeAction={removeFeastPhoto}
      />

      <div>
        <ConfirmAction
          action={deleteFeast}
          fields={{ id: details.id }}
          label="Delete feast"
          title={`Delete ${details.name}?`}
          description="The dishes in it stay on the menu."
        />
      </div>
    </>
  );
}
