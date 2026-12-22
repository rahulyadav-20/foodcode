import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextAreaField, TextField } from "@/components/admin/fields";
import { GROWTH_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { countSegments, findTemplate, inSegment, SEGMENTS, segmentId, TEMPLATES, type Person } from "@/lib/audience";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addCampaign } from "../actions";
import { SendButton, SendNext } from "./send-button";

export const metadata: Metadata = { title: "Campaigns" };

const PATH = "/admin/growth/campaigns";
/** The list under each campaign stays short. "Send next" walks through everyone. */
const SHOWN = 100;

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ segment?: string; template?: string }> }) {
  await requirePermission("manageGrowth");
  const query = await searchParams;
  const segment = segmentId(query.segment);
  const template = findTemplate(query.template);

  const supabase = await createClient();
  const [campaigns, audience] = await Promise.all([
    supabase.from("campaigns").select("id, title, message, created_at, campaign_sends(customer_id)").order("created_at", { ascending: false }).limit(10),
    // Only people who agreed and have not stopped are ever listed.
    supabase.rpc("marketing_audience"),
  ]);
  if (campaigns.error || audience.error) throw new Error("Campaigns could not be read.");

  const everyone: Person[] = audience.data.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    joined: row.joined,
    orders90: row.orders_90,
    ordersAll: row.orders_all,
    lastOrder: row.last_order,
    spendPaise: row.spend_paise,
  }));
  const now = new Date();
  const counts = countSegments(everyone, now);
  const chosen = everyone.filter((person) => inSegment(person, segment, now));
  const about = SEGMENTS.find((s) => s.id === segment)!;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Campaigns</h1>
      <SubNav label="Growth" links={GROWTH_LINKS} current={PATH} />
      <p className="text-sm text-muted-foreground">
        {everyone.length === 1 ? "1 customer has" : `${everyone.length} customers have`} agreed to offers. Each message opens in
        WhatsApp for you to send, with a link to stop.
      </p>

      <SubNav
        label="Who to send to"
        current={`${PATH}?segment=${segment}`}
        links={SEGMENTS.map((s) => ({ href: `${PATH}?segment=${s.id}`, label: `${s.label} (${counts[s.id]})` }))}
      />
      <p className="text-sm text-muted-foreground">
        {about.about} {chosen.length === 1 ? "1 person." : `${chosen.length} people.`}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>New campaign</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <nav aria-label="Ready-made messages" className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Start from:</span>
            {TEMPLATES.map((t) => (
              <Link
                key={t.id}
                href={`${PATH}?segment=${t.segment}&template=${t.id}`}
                aria-current={template?.id === t.id ? "true" : undefined}
                className={cn(buttonVariants({ variant: template?.id === t.id ? "default" : "outline", size: "sm" }))}
              >
                {t.label}
              </Link>
            ))}
          </nav>
          <ActionForm
            key={template?.id ?? "blank"}
            action={addCampaign}
            resetOnSuccess
            aria-label="New campaign"
            className="flex flex-col gap-3"
          >
            <TextField label="Title (only you see it)" name="title" maxLength={80} required defaultValue={template?.title ?? ""} />
            <TextAreaField
              label="Message"
              name="message"
              maxLength={600}
              required
              rows={4}
              defaultValue={template?.message ?? ""}
              hint="{name} becomes the person's first name. Change the message as you like before saving."
            />
            <FormMessage />
            <SubmitButton className="self-start">Save campaign</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {campaigns.data.map((campaign, i) => {
        const sent = new Set(campaign.campaign_sends.map((row) => row.customer_id));
        const waiting = chosen.filter((person) => !sent.has(person.id));
        return (
          <details key={campaign.id} data-campaign={campaign.title} className="rounded-xl border" open={i === 0}>
            <summary className="min-h-11 cursor-pointer p-3 font-heading font-extrabold">
              {campaign.title} <span className="text-sm font-normal text-muted-foreground">({sent.size} sent)</span>
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3">
              <p className="rounded-lg bg-muted p-2 whitespace-pre-wrap">{campaign.message}</p>
              {everyone.length === 0 ? <p className="text-muted-foreground">Nobody has agreed to offers yet.</p> : null}
              {chosen.length === 0 && everyone.length > 0 ? <p className="text-muted-foreground">Nobody is in this group yet. Pick another one above.</p> : null}
              {chosen.length > 0 ? (
                <SendNext
                  campaignId={campaign.id}
                  queue={waiting.map((person) => ({ id: person.id, name: person.name ?? person.phone }))}
                  done={chosen.length - waiting.length}
                  total={chosen.length}
                />
              ) : null}
              <ul className="divide-y">
                {chosen.slice(0, SHOWN).map((person) => (
                  <li key={person.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{person.name ?? "No name"}</span> {person.phone}
                    </span>
                    {sent.has(person.id) ? <Badge variant="outline">Sent</Badge> : null}
                    <SendButton campaignId={campaign.id} customerId={person.id} name={person.name ?? person.phone} sent={sent.has(person.id)} />
                  </li>
                ))}
              </ul>
              {chosen.length > SHOWN ? (
                <p className="text-sm text-muted-foreground">Showing the first {SHOWN} of {chosen.length}. Use “Send next” to reach everyone.</p>
              ) : null}
            </div>
          </details>
        );
      })}
    </>
  );
}
