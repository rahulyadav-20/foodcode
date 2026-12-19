import type { Metadata } from "next";

import { DATA_LINKS, SubNav } from "@/components/admin/sub-nav";
import { requirePermission } from "@/lib/auth/session";
import { toBox, type Row } from "@/lib/data-screen";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "History" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

/** For an edit, only the columns that differ. For a delete, the whole row. */
function lines(before: Row, after: Row | null): string[] {
  return Object.keys(before)
    .filter((name) => !after || (name !== "updated_at" && toBox(before[name]) !== toBox(after[name])))
    .map((name) =>
      after ? `${name}: ${toBox(before[name]) || "empty"} → ${toBox(after[name]) || "empty"}` : `${name}: ${toBox(before[name]) || "empty"}`,
    );
}

export default async function HistoryPage() {
  await requirePermission("manageData");
  const supabase = await createClient();
  const { data, error } = await supabase.from("data_changes").select("*").order("id", { ascending: false }).limit(200);
  if (error) throw new Error("The history could not be read.");

  // Everything one press of Save or Delete touched, together.
  const presses = Map.groupBy(data, (change) => change.change);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">History</h1>
      <SubNav label="Database" links={DATA_LINKS} current="/admin/data/history" />
      <p className="text-sm text-muted-foreground">
        What was edited or deleted on the Database screen, with the values from before. The latest 200 rows.
      </p>
      {presses.size === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">Nothing has been changed here yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {[...presses.values()].map((changes) => (
            <li key={changes[0].change} className="rounded-xl border p-3">
              <p className="font-bold">
                {when.format(new Date(changes[0].at))} · {changes[0].actor_name}
              </p>
              {[...changes].reverse().map((change) => (
                <details key={change.id}>
                  <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
                    {change.action === "delete" ? "Deleted from" : "Changed in"} {change.table_name}
                  </summary>
                  <ul className="rounded-lg bg-muted p-2 text-sm break-words">
                    {lines(change.old_row as Row, change.new_row as Row | null).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </details>
              ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
