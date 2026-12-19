import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { SelectField, TextAreaField, TextField } from "@/components/admin/fields";
import { requirePermission } from "@/lib/auth/session";
import { deleteWarning, explainDataError, keyFrom, toBox, type Column, type Row, type TableInfo } from "@/lib/data-screen";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { deleteRow, saveRow } from "../../actions";

export const metadata: Metadata = { title: "Row" };

function Box({ column, value }: { column: Column; value: unknown }) {
  const text = toBox(value);
  const props = {
    label: column.name,
    name: `value:${column.name}`,
    defaultValue: text,
    hint: `${column.type}${column.nullable ? ", may be empty" : ""}`,
  };
  if (column.type === "boolean") {
    return (
      <SelectField {...props}>
        {column.nullable ? <option value="">empty</option> : null}
        <option value="true">true</option>
        <option value="false">false</option>
      </SelectField>
    );
  }
  return text.length > 60 || text.includes("\n") || column.type === "jsonb" ? (
    <TextAreaField {...props} rows={3} />
  ) : (
    <TextField {...props} />
  );
}

export default async function RowPage({ params, searchParams }: PageProps<"/admin/data/[table]/row">) {
  await requirePermission("manageData");
  const [{ table }, asked] = await Promise.all([params, searchParams]);
  const key = keyFrom(asked.key);
  if (!key) notFound();

  const supabase = await createClient();
  const tables = await supabase.rpc("owner_tables");
  if (tables.error) throw new Error(`The tables could not be read: ${tables.error.message}`);
  const info = (tables.data as unknown as TableInfo[]).find((t) => t.name === table);
  if (!info) notFound();

  const found = await supabase.rpc("owner_rows", { p_table: info.name, p_key: key as Json });
  if (found.error) throw new Error(`The row could not be read: ${found.error.message}`);
  const row = (found.data as unknown as { rows: Row[] }).rows[0];
  if (!row) notFound();

  // Tried and taken back, only to see what goes with it.
  const preview = info.viewOnly
    ? null
    : await supabase.rpc("owner_delete_row", { p_table: info.name, p_key: key as Json, p_preview: true });
  const target = { table: info.name, key: JSON.stringify(key) };

  return (
    <>
      <Link href={`/admin/data/${info.name}`} className="font-semibold underline underline-offset-4">
        ← {info.name}
      </Link>
      <h1 className="font-heading text-2xl font-extrabold">One row of {info.name}</h1>

      {info.viewOnly ? (
        <dl className="divide-y rounded-xl border">
          {info.columns.map((column) => (
            <div key={column.name} className="flex flex-wrap gap-x-4 p-3">
              <dt className="w-40 font-bold">{column.name}</dt>
              <dd className="min-w-0 flex-1 break-words">{toBox(row[column.name]) || "—"}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <ActionForm action={saveRow} aria-label="Edit row" className="flex flex-col gap-3 rounded-xl border p-3">
            {Object.entries(target).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {/* Fresh boxes whenever the stored row is different. */}
            <div key={JSON.stringify(row)} className="grid gap-3 sm:grid-cols-2">
              {info.columns.map((column) =>
                column.fixed ? (
                  <p key={column.name} className="text-sm">
                    <span className="block font-medium">{column.name}</span>
                    <span className="break-words text-muted-foreground">{toBox(row[column.name]) || "—"}</span>
                  </p>
                ) : (
                  <div key={column.name}>
                    <input type="hidden" name={`was:${column.name}`} value={toBox(row[column.name])} />
                    <Box column={column} value={row[column.name]} />
                  </div>
                ),
              )}
            </div>
            <FormMessage />
            <SubmitButton className="self-start">Save changes</SubmitButton>
          </ActionForm>

          <section aria-label="Delete" className="flex flex-col items-start gap-2 rounded-xl border border-destructive/50 p-3">
            {preview?.error ? (
              <p className="text-sm font-semibold">This row cannot be deleted. {explainDataError(preview.error)}</p>
            ) : (
              <>
                <p className="text-sm">
                  {deleteWarning((preview?.data ?? []) as { table: string; action: string; rows: number }[])}
                </p>
                <ConfirmAction
                  action={deleteRow}
                  fields={target}
                  label="Delete row"
                  title={`Delete this row of ${info.name}?`}
                  description={deleteWarning((preview?.data ?? []) as { table: string; action: string; rows: number }[])}
                />
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
