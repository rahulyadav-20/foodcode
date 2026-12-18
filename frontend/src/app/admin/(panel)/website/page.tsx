import type { Metadata } from "next";
import { Fragment } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { CheckboxField, TextAreaField, TextField } from "@/components/admin/fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { paiseToInput } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { createOffer, deleteOffer, saveDetails, updateOffer } from "./actions";

export const metadata: Metadata = { title: "Website" };

export default async function WebsitePage() {
  await requirePermission("manageWebsite");
  const supabase = await createClient();
  const [settings, offers] = await Promise.all([
    supabase.from("settings").select("key, value, updated_by, updated_at"),
    supabase.from("offers").select("*").order("sort_order").order("created_at"),
  ]);
  if (settings.error || offers.error) throw new Error("The website details could not be read.");

  const row = (key: string) => settings.data.find((setting) => setting.key === key);
  const text = (key: string) => {
    const value = row(key)?.value;
    return typeof value === "string" ? value : "";
  };
  const hours = row("opening_hours")?.value as { open?: string; close?: string } | null | undefined;
  const delivery = row("delivery")?.value as { pincodes?: string[]; charge_paise?: number } | null | undefined;
  const version = settings.data.map((setting) => setting.updated_at).sort().at(-1);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Website</h1>

      <Card>
        <CardHeader>
          <CardTitle>Restaurant details</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveDetails} className="grid gap-3 sm:grid-cols-2" aria-label="Restaurant details">
            <Fragment key={version}>
              <TextAreaField label="Address" name="address" className="sm:col-span-2" maxLength={300} defaultValue={text("address")} />
              <TextField label="Phone" name="phone" type="tel" maxLength={20} defaultValue={text("phone")} />
              <TextField label="Email" name="email" type="email" defaultValue={text("email")} />
              <TextField label="Opens at" name="open" type="time" defaultValue={hours?.open ?? ""} />
              <TextField
                label="Closes at"
                name="close"
                type="time"
                defaultValue={hours?.close ?? ""}
                hint={row("opening_hours")?.updated_by ? undefined : "Not shown on the website until you press Save."}
              />
              <TextField label="Seating note" name="seatingNote" className="sm:col-span-2" maxLength={200} defaultValue={text("seating_note")} />
              <TextField
                label="Booking length in minutes"
                name="bookingMinutes"
                type="number"
                min={30}
                max={480}
                className="sm:col-span-2"
                defaultValue={Number(row("booking_minutes")?.value ?? 120)}
                hint="How long a booked table is kept for a guest."
              />
              <TextField
                label="WhatsApp order number"
                name="whatsapp"
                type="tel"
                className="sm:col-span-2"
                maxLength={20}
                defaultValue={text("whatsapp_number")}
                hint="Adds an “Order on WhatsApp” button at checkout. Leave empty to hide it."
              />
              <TextField
                label="Delivery PIN codes"
                name="pincodes"
                maxLength={400}
                defaultValue={delivery?.pincodes?.join(", ") ?? ""}
                hint="Separate with commas. Delivery stays off until online payment is added."
              />
              <TextField
                label="Delivery charge in ₹"
                name="deliveryCharge"
                inputMode="decimal"
                maxLength={9}
                defaultValue={delivery?.pincodes?.length ? paiseToInput(delivery.charge_paise ?? 0) : ""}
              />
            </Fragment>
            <SubmitButton className="sm:justify-self-start">Save details</SubmitButton>
            <FormMessage className="sm:col-span-2" />
          </ActionForm>
        </CardContent>
      </Card>

      <h2 className="font-heading text-xl font-extrabold">Offers</h2>
      {offers.data.length === 0 ? (
        <p className="text-muted-foreground">There are no offers. The website hides the offers section.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {offers.data.map((offer) => (
            <li key={offer.id} className="flex flex-col gap-2 p-3" data-offer={offer.title}>
              <ActionForm action={updateOffer} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
                <input type="hidden" name="id" value={offer.id} />
                <Fragment key={offer.updated_at}>
                  <TextField label="Offer title" name="title" maxLength={80} required defaultValue={offer.title} />
                  <TextField label="Position" name="sortOrder" type="number" min={0} max={9999} defaultValue={offer.sort_order} />
                  <CheckboxField label="Show" name="isActive" defaultChecked={offer.is_active} />
                  <TextAreaField label="Details" name="body" className="sm:col-span-3" maxLength={300} defaultValue={offer.body} />
                </Fragment>
                <SubmitButton size="sm" className="sm:justify-self-start">
                  Save
                </SubmitButton>
                <FormMessage className="sm:col-span-3" />
              </ActionForm>
              <div>
                <ConfirmAction
                  action={deleteOffer}
                  fields={{ id: offer.id }}
                  label="Delete"
                  title={`Delete ${offer.title}?`}
                  description="It is removed from the website."
                  triggerVariant="ghost"
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add offer</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={createOffer} resetOnSuccess className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end" aria-label="Add offer">
            <TextField label="New offer title" name="title" maxLength={80} required />
            <TextField label="Position" name="sortOrder" type="number" min={0} max={9999} defaultValue={100} />
            <CheckboxField label="Show" name="isActive" defaultChecked />
            <TextAreaField label="Details" name="body" className="sm:col-span-3" maxLength={300} />
            <SubmitButton size="sm" pendingText="Adding…" className="sm:justify-self-start">
              Add offer
            </SubmitButton>
            <FormMessage className="sm:col-span-3" />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
