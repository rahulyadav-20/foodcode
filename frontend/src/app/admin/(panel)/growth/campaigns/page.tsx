import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextAreaField, TextField } from "@/components/admin/fields";
import { GROWTH_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addCampaign } from "../actions";
import { SendButton } from "./send-button";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  await requirePermission("manageGrowth");
  const supabase = await createClient();
  const [campaigns, agreed] = await Promise.all([
    supabase.from("campaigns").select("id, title, message, created_at, campaign_sends(customer_id)").order("created_at", { ascending: false }).limit(10),
    // Only people who agreed and have not stopped are ever listed.
    supabase.from("customers").select("id, name, phone").eq("marketing_ok", true).is("stopped_at", null).order("name").limit(500),
  ]);
  if (campaigns.error || agreed.error) throw new Error("Campaigns could not be read.");

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Campaigns</h1>
      <SubNav label="Growth" links={GROWTH_LINKS} current="/admin/growth/campaigns" />
      <p className="text-sm text-muted-foreground">
        {agreed.data.length === 1 ? "1 customer has" : `${agreed.data.length} customers have`} agreed to offers. Each message
        opens in WhatsApp for you to send, with a link to stop.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>New campaign</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addCampaign} resetOnSuccess aria-label="New campaign" className="flex flex-col gap-3">
            <TextField label="Title (only you see it)" name="title" maxLength={80} required />
            <TextAreaField label="Message" name="message" maxLength={600} required />
            <FormMessage />
            <SubmitButton className="self-start">Save campaign</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {campaigns.data.map((campaign, i) => {
        const sent = new Set(campaign.campaign_sends.map((row) => row.customer_id));
        return (
          <details key={campaign.id} data-campaign={campaign.title} className="rounded-xl border" open={i === 0}>
            <summary className="min-h-11 cursor-pointer p-3 font-heading font-extrabold">
              {campaign.title} <span className="text-sm font-normal text-muted-foreground">({sent.size} sent)</span>
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3">
              <p className="rounded-lg bg-muted p-2 whitespace-pre-wrap">{campaign.message}</p>
              {agreed.data.length === 0 ? <p className="text-muted-foreground">Nobody has agreed to offers yet.</p> : null}
              <ul className="divide-y">
                {agreed.data.map((person) => (
                  <li key={person.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{person.name ?? "No name"}</span> {person.phone}
                    </span>
                    {sent.has(person.id) ? <Badge variant="outline">Sent</Badge> : null}
                    <SendButton campaignId={campaign.id} customerId={person.id} name={person.name ?? person.phone} sent={sent.has(person.id)} />
                  </li>
                ))}
              </ul>
            </div>
          </details>
        );
      })}
    </>
  );
}
