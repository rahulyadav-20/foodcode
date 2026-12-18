"use client";

import { MessageCircle } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { sendCampaign } from "../actions";

export function SendButton({ campaignId, customerId, name, sent }: { campaignId: string; customerId: string; name: string; sent: boolean }) {
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const send = () => {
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

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" size="sm" variant={sent ? "outline" : "default"} disabled={pending} onClick={send} aria-label={`Send to ${name}`}>
        <MessageCircle aria-hidden="true" />
        {sent ? "Send again" : "Send on WhatsApp"}
      </Button>
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {problem}
      </p>
    </div>
  );
}
