"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";

import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { replyDraft, reviewRequest, type Stars } from "@/lib/google";
import { normalisePhone } from "@/lib/phone";
import { whatsappLink } from "@/lib/orders/whatsapp";

/** Puts the text on the clipboard. Where the browser refuses, it says so. */
function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 3000);
  };
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        {state === "done" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {state === "done" ? "Copied" : "Copy"}
      </Button>
      <span role="status" className="text-sm font-semibold text-destructive empty:hidden">
        {state === "failed" ? "Your browser did not allow it. Select the text and copy it." : ""}
      </span>
    </>
  );
}

/** Text to copy into Google. Shows how many characters are used, when there is a limit. */
export function CopyBox({ label, text, limit }: { label: string; text: string; limit?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`copy-${label}`}>{label}</Label>
      <Textarea id={`copy-${label}`} readOnly value={text} rows={5} />
      <div className="flex items-center gap-3">
        <CopyButton text={text} />
        {limit ? (
          <span className="text-sm text-muted-foreground">
            {text.length} of {limit} letters
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Opens WhatsApp with the review message ready for one guest. */
export function AskForReview({ link }: { link: string }) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const phone = normalisePhone(number);

  const open = () => {
    if (!phone) return;
    window.open(whatsappLink(phone, reviewRequest(name, link)), "_blank", "noopener");
  };

  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Ask a guest for a review">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ask-name">Guest name (optional)</Label>
          <Input id="ask-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ask-phone">Mobile number</Label>
          <Input id="ask-phone" type="tel" inputMode="tel" value={number} maxLength={16} onChange={(event) => setNumber(event.target.value)} />
        </div>
      </div>
      <p className="rounded-lg bg-muted p-2 text-sm whitespace-pre-wrap">{reviewRequest(name, link)}</p>
      <Button type="button" className="self-start" disabled={!phone} onClick={open}>
        <MessageCircle aria-hidden="true" />
        Open in WhatsApp
      </Button>
    </div>
  );
}

/** A reply to start from. The text can be changed here before it is copied. */
export function ReplyHelper({ phone }: { phone: string }) {
  const [stars, setStars] = useState<Stars>(5);
  const [guest, setGuest] = useState("");
  // Typing in the box takes over from the draft until the stars or the name change again.
  const [edited, setEdited] = useState<string | null>(null);
  const draft = edited ?? replyDraft(stars, guest, phone);

  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Reply to a review">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reply-stars">Stars the guest gave</Label>
          <NativeSelect
            id="reply-stars"
            className="w-full"
            value={stars}
            onChange={(event) => {
              setStars(Number(event.target.value) as Stars);
              setEdited(null);
            }}
          >
            {([5, 4, 3, 2, 1] as const).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "star" : "stars"}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reply-guest">Guest name (optional)</Label>
          <Input
            id="reply-guest"
            value={guest}
            maxLength={60}
            onChange={(event) => {
              setGuest(event.target.value);
              setEdited(null);
            }}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reply-text">Your reply</Label>
        <Textarea id="reply-text" value={draft} rows={5} onChange={(event) => setEdited(event.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <CopyButton text={draft} />
      </div>
    </div>
  );
}
