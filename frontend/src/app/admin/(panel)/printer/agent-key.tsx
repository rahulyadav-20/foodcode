"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { makePrinterKey, removePrinterKey } from "./actions";

/** Makes and shows the key for the helper program, once. */
export function AgentKey({ site, hasKey }: { site: string; hasKey: boolean }) {
  const [key, setKey] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const make = () =>
    startTransition(async () => {
      setProblem("");
      const result = await makePrinterKey().catch(() => null);
      if (result?.ok) setKey(result.key);
      else setProblem(result?.message ?? "The key could not be made.");
    });
  const remove = () =>
    startTransition(async () => {
      setProblem("");
      const result = await removePrinterKey().catch(() => null);
      if (result?.ok) setKey("");
      else setProblem(result?.message ?? "The key could not be removed.");
    });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {hasKey ? "A key is set. The helper program is allowed in." : "No key yet, so no helper program can print for you."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={hasKey ? "outline" : "default"} disabled={pending} onClick={make}>
          {hasKey ? "Make a new key" : "Make a key"}
        </Button>
        {hasKey ? (
          <Button type="button" variant="outline" disabled={pending} onClick={remove}>
            Turn it off
          </Button>
        ) : null}
      </div>
      {key ? (
        <div className="flex flex-col gap-2 rounded-lg border bg-muted p-3 text-sm">
          <p className="font-semibold">Copy this now. It is not shown again, and a new key ends the old one.</p>
          <p className="break-all font-mono" data-testid="agent-key">
            {key}
          </p>
          <p>Then, on the computer by the printer, run:</p>
          <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap break-all">
            node foodcode-printer.mjs --site {site} --key {key} --printer 192.168.1.50
          </pre>
          <p className="text-muted-foreground">Change 192.168.1.50 to your printer’s own address.</p>
        </div>
      ) : null}
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {problem}
      </p>
    </div>
  );
}
