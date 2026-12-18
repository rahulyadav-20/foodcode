"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmPointsCode, pointsFor, sendPointsCode } from "./actions";

/**
 * Using points: see the balance, send a code to the customer's phone, and check
 * what they read back. A new number starts this again (the parent gives it a key).
 */
export function LoyaltyPanel({
  phone,
  minPoints,
  points,
  onPoints,
}: {
  phone: string;
  minPoints: number;
  points: string;
  onPoints: (value: string) => void;
}) {
  const [balance, setBalance] = useState<number | null>(null);
  const [stage, setStage] = useState<"look" | "send" | "enter" | "ready">("look");
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const run = (work: () => Promise<void>) => {
    setProblem("");
    startTransition(async () => {
      try {
        await work();
      } catch {
        setProblem("Check the connection and try again.");
      }
    });
  };
  const look = () =>
    run(async () => {
      const result = await pointsFor(phone);
      if (!result.ok) return setProblem(result.message);
      setBalance(result.balance);
      setStage(result.balance >= minPoints ? "send" : "look");
    });
  const send = () => {
    // Opened during the tap, so the browser does not block it.
    const tab = window.open("", "_blank");
    run(async () => {
      const result = await sendPointsCode(phone);
      if (!result.ok) {
        tab?.close();
        return setProblem(result.message);
      }
      if (tab) {
        tab.opener = null;
        tab.location.href = result.url;
      }
      setStage("enter");
    });
  };
  const confirm = () =>
    run(async () => {
      const result = await confirmPointsCode(phone, code);
      if (!result.ok) return setProblem(result.message);
      setStage("ready");
      onPoints(String(balance));
    });

  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border p-2">
      <legend className="px-1 text-sm font-semibold">Loyalty points</legend>
      {balance === null ? null : (
        <p role="status" className="text-sm font-semibold">
          {balance} points{balance < minPoints ? ` (at least ${minPoints} are needed)` : ""}
        </p>
      )}
      {stage === "look" ? (
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={look}>
          Check points
        </Button>
      ) : null}
      {stage === "send" ? (
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={send}>
          Send code on WhatsApp
        </Button>
      ) : null}
      {stage === "enter" ? (
        <div className="flex items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="pos-code">Code from the customer</Label>
            <Input id="pos-code" inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} />
          </div>
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={confirm}>
            Confirm code
          </Button>
        </div>
      ) : null}
      {stage === "ready" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="pos-points">Points to use</Label>
          <Input id="pos-points" inputMode="numeric" maxLength={7} value={points} onChange={(event) => onPoints(event.target.value)} />
        </div>
      ) : null}
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {problem}
      </p>
    </fieldset>
  );
}
