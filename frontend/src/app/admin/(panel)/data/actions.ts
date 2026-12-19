"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { denied, fail, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { changesFrom, explainDataError, keyFrom, tableName, type Row, type TableInfo } from "@/lib/data-screen";
import type { Json } from "@/lib/supabase/database.types";

function targetFrom(formData: FormData) {
  const table = String(formData.get("table") ?? "");
  const key = keyFrom(formData.get("key"));
  return tableName.test(table) && key ? { table, key: key as Json } : null;
}

export async function saveRow(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageData");
  if (!ctx) return denied();
  const target = targetFrom(formData);
  if (!target) return fail("That could not be understood.");

  const tables = await ctx.supabase.rpc("owner_tables");
  if (tables.error) return fail(explainDataError(tables.error));
  const info = (tables.data as unknown as TableInfo[]).find((t) => t.name === target.table);
  if (!info) return fail("That table is not there.");

  const changes = changesFrom(formData, info.columns);
  if ("problem" in changes) return fail(changes.problem);
  if (Object.keys(changes.values).length === 0) return ok("Nothing was changed.");

  const { error } = await ctx.supabase.rpc("owner_update_row", {
    p_table: target.table,
    p_key: target.key,
    p_values: changes.values as Json,
  });
  if (error) return fail(explainDataError(error));
  // Any screen, and the website, may show this row.
  revalidatePath("/", "layout");
  return ok("Saved.");
}

export async function deleteRow(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageData");
  if (!ctx) return denied();
  const target = targetFrom(formData);
  if (!target) return fail("That could not be understood.");

  const { error } = await ctx.supabase.rpc("owner_delete_row", { p_table: target.table, p_key: target.key });
  if (error) return fail(explainDataError(error));
  revalidatePath("/", "layout");
  redirect(`/admin/data/${target.table}`);
}

export type QueryResult = { sql: string; rows?: Row[]; error?: string; at?: number };

export async function runQuery(_: QueryResult, formData: FormData): Promise<QueryResult> {
  const sql = String(formData.get("sql") ?? "");
  const ctx = await authorize("manageData");
  if (!ctx) return { sql, error: "You do not have permission to do this." };
  if (!sql.trim()) return { sql, error: "Type a question first." };
  if (sql.length > 5000) return { sql, error: "That question is too long." };

  const { data, error } = await ctx.supabase.rpc("owner_query", { p_sql: sql });
  if (error) {
    const message = /syntax error|read-only|permission denied|WITH clause/.test(error.message)
      ? `${error.message}. Only questions that start with SELECT or WITH work here.`
      : error.message;
    return { sql, error: message, at: Date.now() };
  }
  return { sql, rows: data as unknown as Row[], at: Date.now() };
}
