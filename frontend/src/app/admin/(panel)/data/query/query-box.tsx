"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { rowsToCsv } from "@/lib/csv";
import { QUERY_EXAMPLES } from "@/lib/data-examples";
import type { Row } from "@/lib/data-screen";
import { runQuery, type QueryResult } from "../actions";
import { RowsTable } from "../rows-table";

const LIMIT = 1000;

function download(rows: Row[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([rowsToCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = "foodcode-query.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

export function QueryBox() {
  const [result, run, pending] = useActionState(runQuery, { sql: "" } satisfies QueryResult);
  const [sql, setSql] = useState("");
  // One row over the limit means there was more.
  const rows = result.rows?.slice(0, LIMIT);
  const more = (result.rows?.length ?? 0) > LIMIT;

  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Ready questions">
        {QUERY_EXAMPLES.map((example) => (
          <Button key={example.label} type="button" variant="outline" onClick={() => setSql(example.sql)}>
            {example.label}
          </Button>
        ))}
      </div>
      <form action={run} className="flex flex-col gap-2">
        <Textarea
          name="sql"
          aria-label="Query"
          value={sql}
          onChange={(event) => setSql(event.target.value)}
          rows={8}
          maxLength={5000}
          spellCheck={false}
          placeholder="select * from orders limit 20"
          className="font-mono text-sm"
        />
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? "Running…" : "Run"}
        </Button>
      </form>

      {!pending && result.error ? (
        <p role="alert" className="font-semibold break-words text-destructive">
          {result.error}
        </p>
      ) : null}
      {!pending && rows ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p role="status" className="font-semibold">
              {rows.length} {rows.length === 1 ? "row" : "rows"}
              {more ? `. Only the first ${LIMIT} are shown.` : ""}
            </p>
            {rows.length ? (
              <Button type="button" variant="outline" onClick={() => download(rows)}>
                Download CSV
              </Button>
            ) : null}
          </div>
          {rows.length ? <RowsTable rows={rows} columns={Object.keys(rows[0])} /> : null}
        </>
      ) : null}
    </>
  );
}
