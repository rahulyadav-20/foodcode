"use client";

import { Printer } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useDevice } from "@/lib/print/device";
import { printTicket } from "@/lib/print/run";
import type { Ticket } from "@/lib/print/ticket";
import { PrinterError } from "@/lib/print/transports";

/** Prints this ticket again on the printer this device is set up with. Not shown when it has none. */
export function SendToPrinter({ ticket }: { ticket: Ticket }) {
  const device = useDevice();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (device.method === "off" || device.method === "window") return null;

  const print = async () => {
    setBusy(true);
    setMessage("");
    try {
      await printTicket(ticket, device);
      setMessage("Sent to the printer.");
    } catch (error) {
      setMessage(error instanceof PrinterError ? error.message : "It could not be printed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={print}>
        <Printer aria-hidden="true" />
        Send to the printer
      </Button>
      <span role="status" className="text-sm font-semibold empty:hidden">
        {message}
      </span>
    </>
  );
}
