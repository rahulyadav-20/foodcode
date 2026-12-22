"use client";

import { MessageCircle, SkipForward } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { sendCampaign } from "../actions";

/** Opens WhatsApp for one person. The staff member still presses Send there. */
function useSend(campaignId: string) {
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const send = (customerId: string) => {
    setProblem("");
    // Opened now, during the tap, so the browser does not block it.
    const tab = window.open("", "_blank");
    startTransition(async () => {
      const result = await sendCampaign(campaignId, customerId).catch(() => null);
      if (result?.ok) {
        if (tab) {
          tab.opener = null;
          tab.location.href = result.url;
        } else {
          window.location.href = result.url;
        }
      } else {
        tab?.close();
        setProblem(result?.message ?? "It could not be prepared.");
      }
    });
  };
  return { send, pending, problem };
}

export function SendButton({ campaignId, customerId, name, sent }: { campaignId: string; customerId: string; name: string; sent: boolean }) {
  const { send, pending, problem } = useSend(campaignId);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" size="sm" variant={sent ? "outline" : "default"} disabled={pending} onClick={() => send(customerId)} aria-label={`Send to ${name}`}>
        <MessageCircle aria-hidden="true" />
        {sent ? "Send again" : "Send on WhatsApp"}
      </Button>
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {problem}
      </p>
    </div>
  );
}

/**
 * One big button that walks down the list: each tap opens WhatsApp for the next
 * person who has not been sent this message yet.
 */
export function SendNext({ campaignId, queue, done, total }: { campaignId: string; queue: { id: string; name: string }[]; done: number; total: number }) {
  const { send, pending, problem } = useSend(campaignId);
  const next = queue[0];

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/50 p-3">
      <p className="text-sm font-semibold">
        {done} of {total} sent
      </p>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Messages sent"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="h-full bg-tone" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
      {next ? (
        <Button type="button" size="lg" disabled={pending} onClick={() => send(next.id)}>
          <SkipForward aria-hidden="true" />
          Send next: {next.name} ({queue.length} left)
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">Everyone in this group has been sent this message.</p>
      )}
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {problem}
      </p>
    </div>
  );
}
