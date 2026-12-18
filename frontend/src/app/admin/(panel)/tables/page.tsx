import type { Metadata } from "next";
import { Fragment } from "react";
import QRCode from "qrcode";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { PrintButton } from "@/components/admin/print-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { requestOrigin } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { addTable, updateTable } from "./actions";

export const metadata: Metadata = { title: "Tables" };

/** Where a table is drawn on the booking floor plan. */
function Place({ x, y }: { x: number; y: number }) {
  const numbers = (count: number) =>
    Array.from({ length: count }, (_, i) => (
      <option key={i} value={i + 1}>
        {i + 1}
      </option>
    ));
  return (
    <>
      <SelectField label="Place across" name="floorX" defaultValue={x}>
        {numbers(4)}
      </SelectField>
      <SelectField label="Place down" name="floorY" defaultValue={y}>
        {numbers(6)}
      </SelectField>
    </>
  );
}

export default async function TablesPage() {
  await requirePermission("manageTables");
  const supabase = await createClient();
  const { data, error } = await supabase.from("restaurant_tables").select("*").order("name");
  if (error) throw new Error("The tables could not be read.");

  const origin = await requestOrigin();
  const tables = await Promise.all(
    data.map(async (table) => {
      const url = `${origin}/t/${table.code}`;
      return { ...table, url, qr: await QRCode.toDataURL(url, { margin: 2, width: 480 }) };
    }),
  );
  const local = /\/\/(localhost|127\.)/.test(origin);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="font-heading text-2xl font-extrabold">Tables</h1>
        {tables.length ? <PrintButton>Print QR codes</PrintButton> : null}
      </div>
      {local ? (
        <Alert variant="destructive" className="print:hidden">
          <AlertTitle>These codes will not work on a phone yet</AlertTitle>
          <AlertDescription>
            They point to this computer. Print them after the website is live, or open admin using the computer’s network
            address.
          </AlertDescription>
        </Alert>
      ) : null}

      <ul className="grid gap-4 sm:grid-cols-2">
        {tables.map((table) => (
          <li key={table.id} data-table={table.name} className="flex flex-col gap-3 rounded-xl border p-3 print:break-inside-avoid">
            <figure className={table.is_active ? "flex flex-col items-center gap-1 text-center" : "hidden"}>
              <p className="hidden font-heading text-2xl font-extrabold print:block">FOOD CODE</p>
              {/* A data: picture made here, so there is nothing for next/image to fetch. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={table.qr} alt={`QR code for ${table.name}`} width={220} height={220} className="rounded-lg bg-white" />
              <figcaption>
                <span className="block font-heading text-xl font-extrabold">{table.name}</span>
                <span className="hidden print:block">Scan to see the menu and order</span>
                <a className="block text-sm break-all underline print:hidden" href={table.url} target="_blank">
                  {table.url}
                </a>
              </figcaption>
            </figure>
            {table.is_active ? null : <p className="font-semibold print:hidden">{table.name} is switched off.</p>}
            <ActionForm action={updateTable} className="grid grid-cols-[2fr_1fr] gap-2 print:hidden">
              <input type="hidden" name="id" value={table.id} />
              <Fragment key={table.updated_at}>
                <TextField label="Table name" name="name" maxLength={30} required defaultValue={table.name} />
                <TextField label="Seats" name="seats" type="number" min={1} max={20} required defaultValue={table.seats} />
                <Place x={table.floor_x} y={table.floor_y} />
                <CheckboxField label="In use" name="isActive" defaultChecked={table.is_active} />
              </Fragment>
              <SubmitButton size="sm">Save</SubmitButton>
              <FormMessage className="col-span-2" />
            </ActionForm>
          </li>
        ))}
      </ul>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Add table</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addTable} resetOnSuccess aria-label="Add table" className="grid grid-cols-2 gap-3 sm:items-end">
            <TextField label="New table name" name="name" maxLength={30} required />
            <TextField label="Number of seats" name="seats" type="number" min={1} max={20} defaultValue={4} required />
            <Place x={1} y={1} />
            <SubmitButton pendingText="Adding…">Add table</SubmitButton>
            <FormMessage className="col-span-2" />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
