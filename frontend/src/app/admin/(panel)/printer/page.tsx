import type { Metadata } from "next";

import { SettingsTabs } from "@/components/admin/settings-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { KEY_SETTING } from "@/lib/print/agent-key";
import { paperWidth } from "@/lib/print/ticket";
import { requestOrigin } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { AgentKey } from "./agent-key";
import { PrinterPanel } from "./printer-panel";

export const metadata: Metadata = { title: "Printer" };

export default async function PrinterPage() {
  const staff = await requirePermission("usePrinter");
  const db = createAdminClient();
  // The kitchen may not read settings itself, and the paper width is not private.
  const [width, key, site] = await Promise.all([
    db.from("settings").select("value").eq("key", "printer_width_mm").maybeSingle(),
    can(staff.role, "manageWebsite") ? db.from("settings").select("value").eq("key", KEY_SETTING).maybeSingle() : null,
    requestOrigin(),
  ]);
  const owner = can(staff.role, "manageWebsite");

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Printer</h1>
      <SettingsTabs role={staff.role} current="/admin/printer" />
      <p className="text-sm text-muted-foreground">
        Kitchen tickets (KOT) print by themselves when an order is accepted, on the device you set up here. Keep this website open on that
        device. Each computer or phone has its own setting.
      </p>
      <PrinterPanel widthMm={paperWidth(width.data?.value)} canChangeWidth={owner} />
      {owner ? (
        <Card>
          <CardHeader>
            <CardTitle>Network (Wi-Fi or cable) printer</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              A website cannot reach a printer on your network by itself. A small helper program, on one computer in the restaurant that stays on,
              asks this website for new tickets and sends them to the printer. It needs{" "}
              <a className="underline underline-offset-4" href="https://nodejs.org" target="_blank" rel="noopener">
                Node.js
              </a>{" "}
              (version 18 or newer) and the printer’s address. Hold the printer’s feed button while switching it on to print its address.
            </p>
            <p className="text-sm">
              <a className="font-semibold underline underline-offset-4" href="/foodcode-printer.mjs" download>
                Download the helper program
              </a>
            </p>
            <AgentKey site={site} hasKey={typeof key?.data?.value === "string" && key.data.value.length === 64} />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
