import type { Metadata } from "next";
import QRCode from "qrcode";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/fields";
import { PrintButton } from "@/components/admin/print-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { checklist, DESCRIPTION_LIMIT, profileDescription, type Facts } from "@/lib/google";
import { requestOrigin } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { saveReviewLink } from "./actions";
import { AskForReview, CopyBox, ReplyHelper } from "./helpers";

export const metadata: Metadata = { title: "Google" };

export default async function GooglePage() {
  await requirePermission("manageGrowth");
  const supabase = await createClient();
  const [settings, categories, origin] = await Promise.all([
    supabase.from("settings").select("key, value").in("key", ["address", "phone", "opening_hours", "google_review_link"]),
    supabase.from("categories").select("name").eq("is_active", true).order("sort_order").limit(8),
    requestOrigin(),
  ]);
  if (settings.error || categories.error) throw new Error("The Google page could not be read.");

  const value = (key: string) => settings.data.find((row) => row.key === key)?.value;
  const text = (key: string) => (typeof value(key) === "string" ? (value(key) as string) : "");
  const facts: Facts = {
    address: text("address"),
    phone: text("phone"),
    hours: (value("opening_hours") as Facts["hours"]) ?? null,
    website: origin,
    sections: categories.data.map((row) => row.name),
  };
  const link = text("google_review_link");
  const qr = link ? await QRCode.toDataURL(link, { margin: 2, width: 480 }) : null;
  const checks = checklist(facts, link !== "");

  return (
    <>
      {link && qr ? (
        // Only on paper: the card that goes on the tables.
        <figure className="hidden flex-col items-center gap-4 text-center print:flex">
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated picture, not a file to optimise */}
          <img src={qr} alt="QR code that opens your Google review form" width={360} height={360} />
          <figcaption className="font-heading text-3xl font-extrabold">Liked your meal? Rate us on Google</figcaption>
        </figure>
      ) : null}
      <h1 className="font-heading text-2xl font-extrabold print:hidden">Google</h1>
      <p className="text-sm text-muted-foreground print:hidden">
        Help for your Google Business Profile: more reviews, replies to reviews and the words for your profile. This page does
        not change your Google profile for you. Google only allows that after an approval, so you paste the text there yourself.
      </p>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Get more reviews</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ActionForm action={saveReviewLink} aria-label="Review link" className="flex flex-col gap-3">
            <TextField
              label="Your Google review link"
              name="link"
              defaultValue={link}
              placeholder="https://g.page/r/..."
              hint="On Google, open your Business Profile, press “Ask for reviews” and copy the link. A Place ID (it begins with ChIJ) also works."
            />
            <FormMessage />
            <SubmitButton className="self-start">Save link</SubmitButton>
          </ActionForm>

          {link && qr ? (
            <>
              <div className="flex flex-wrap items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- a generated picture, not a file to optimise */}
                <img src={qr} alt="QR code that opens your Google review form" width={160} height={160} className="rounded-lg border bg-white p-1" />
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">Print this and put it on the tables or the bill. Guests scan it and rate you.</p>
                  <PrintButton>Print</PrintButton>
                </div>
              </div>
              <AskForReview link={link} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Save your link to get a QR code to print and a message to send to guests.</p>
          )}
        </CardContent>
      </Card>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Reply to a review</CardTitle>
        </CardHeader>
        <CardContent>
          <ReplyHelper phone={facts.phone} />
        </CardContent>
      </Card>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Words for your profile</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <CopyBox label="Business description" text={profileDescription(facts)} limit={DESCRIPTION_LIMIT} />
          <p className="text-sm text-muted-foreground">
            Made from your website details and menu sections. Read it, change anything that is wrong, then paste it into Google.
          </p>
        </CardContent>
      </Card>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Checklist</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {checks.map((check) => (
              <li key={check.id} className="flex flex-wrap items-start gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{check.label}</span>
                  <span className="block text-sm text-muted-foreground">{check.help}</span>
                </span>
                {check.done === null ? <Badge variant="outline">Check on Google</Badge> : check.done ? <Badge variant="outline" className="border-[#1d7a34] text-[#1d7a34] dark:border-[#5fd37b] dark:text-[#5fd37b]">Done</Badge> : <Badge variant="destructive">To do</Badge>}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
