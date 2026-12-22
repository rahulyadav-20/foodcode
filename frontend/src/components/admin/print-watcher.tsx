"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { useDevice, saveDevice, type Device } from "@/lib/print/device";
import { ensureReady, printTicket } from "@/lib/print/run";
import { setStatus, usePrinterStatus } from "@/lib/print/status";
import type { Ticket } from "@/lib/print/ticket";
import { connect, PrinterError } from "@/lib/print/transports";
import { cn } from "@/lib/utils";

const PRINTED = "fc-printed";
const JSON_POST = { method: "POST", headers: { "Content-Type": "application/json" } } as const;

/** Tickets this device has printed, so one that is offered again is not printed twice. */
function printedBefore(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(PRINTED) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function remember(ids: Set<string>) {
  try {
    window.localStorage.setItem(PRINTED, JSON.stringify([...ids].slice(-40)));
  } catch {
    // No storage: a ticket offered again in the next minute could print twice.
  }
}

async function tellDone(id: string): Promise<boolean> {
  for (let tries = 0; tries < 3; tries++) {
    const answer = await fetch("/admin/printer/done", { ...JSON_POST, body: JSON.stringify({ id }) }).catch(() => null);
    if (answer?.ok) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * On a screen with a printer: every few seconds asks which accepted orders have no
 * kitchen ticket, takes them one at a time and prints them. It shows a small printer
 * button in the top bar, which turns red when something needs doing.
 */
export function PrintWatcher() {
  const device = useDevice();
  const status = usePrinterStatus();
  const latest = useRef(device);
  useEffect(() => {
    latest.current = device;
  }, [device]);

  useEffect(() => {
    if (!device.auto || device.method === "off") return;
    let stopped = false;
    let busy = false;
    const printed = printedBefore();

    const round = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const asked = await fetch("/admin/printer/jobs", { cache: "no-store", redirect: "manual" }).catch(() => null);
        // Signed out or offline: nothing to do now.
        if (!asked?.ok) return;
        const { ids } = (await asked.json()) as { ids: string[] };
        if (!ids.length) {
          // Still check the printer is there, so a problem shows before the next order.
          if (!(await ensureReady(latest.current).catch(() => false))) setStatus({ problem: "The printer is not connected." });
          return;
        }
        // Do not take a ticket this device cannot print.
        if (!(await ensureReady(latest.current).catch(() => false))) {
          setStatus({ problem: "The printer is not connected. Press the red printer button." });
          return;
        }
        for (const id of ids) {
          if (stopped) return;
          if (printed.has(id)) {
            await tellDone(id);
            continue;
          }
          const claimed = await fetch("/admin/printer/claim", { ...JSON_POST, body: JSON.stringify({ id }) }).catch(() => null);
          if (claimed?.status !== 200) continue;
          const { ticket } = (await claimed.json()) as { ticket: Ticket };
          try {
            await printTicket(ticket, latest.current);
          } catch (error) {
            // Not marked done: another try comes after the minute is up.
            setStatus({ problem: error instanceof PrinterError ? error.message : "The ticket could not be printed." });
            return;
          }
          printed.add(id);
          remember(printed);
          await tellDone(id);
        }
      } finally {
        busy = false;
      }
    };

    void round();
    const timer = setInterval(round, 4000);
    // The Counter has just sent an order: no need to wait for the next round.
    const now = () => void round();
    window.addEventListener("fc-print-now", now);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("fc-print-now", now);
    };
  }, [device.auto, device.method]);

  if (!device.auto || device.method === "off") return null;

  const bad = Boolean(status.problem);
  const fix = async () => {
    // A tap: the one time a Bluetooth printer can be chosen from the list.
    const current: Device = latest.current;
    try {
      const link = await connect(current, true);
      if (link) {
        saveDevice({ ...current, remembered: link.id });
        setStatus({ connected: link.name, problem: "" });
      }
    } catch (error) {
      setStatus({ problem: error instanceof PrinterError ? error.message : "The printer could not be connected." });
    }
  };

  const label = bad ? `Printer problem: ${status.problem}` : "Printer is on. Kitchen tickets print by themselves.";
  const style = cn(
    "relative flex size-11 shrink-0 items-center justify-center rounded-lg border",
    bad ? "border-[#b3261e] bg-[#b3261e] text-white" : "bg-card",
  );
  const dot = <span aria-hidden="true" className={cn("absolute top-1.5 right-1.5 size-2.5 rounded-full", bad ? "bg-white" : "bg-[#1d7a34]")} />;

  // A Bluetooth printer is chosen from a list, which needs a tap right here.
  return device.method === "bluetooth" && bad ? (
    <button type="button" onClick={fix} aria-label={label} title={label} className={style}>
      <Printer aria-hidden="true" />
      {dot}
    </button>
  ) : (
    <Link href="/admin/printer" aria-label={label} title={label} className={style}>
      <Printer aria-hidden="true" />
      {dot}
    </Link>
  );
}
