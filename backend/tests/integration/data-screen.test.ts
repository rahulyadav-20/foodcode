/**
 * The owner's Database screen: who may use it, that a question can never change
 * anything, and that edits and deletes keep what was there.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { QUERY_EXAMPLES } from "../../../frontend/src/lib/data-examples";
import {
  anonDb,
  createTempStaff,
  createWebOrder,
  removeCustomers,
  removeOrders,
  removeStaff,
  serviceDb,
  signedInDb,
  tempPhone,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const phone = tempPhone();

type Db = Awaited<ReturnType<typeof signedInDb>>;
type Row = Record<string, unknown>;

let owner: TempStaff;
let manager: TempStaff;
let ownerDb: Db;
let managerDb: Db;

beforeAll(async () => {
  [owner, manager] = await Promise.all([createTempStaff("owner"), createTempStaff("manager")]);
  [ownerDb, managerDb] = await Promise.all([signedInDb(owner), signedInDb(manager)]);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeCustomers([phone]);
  await serviceDb().from("expenses").delete().like("note", `${PREFIX}%`);
  await removeStaff([manager, owner]);
});

const ask = async (sql: string) => {
  const { data, error } = await ownerDb.rpc("owner_query", { p_sql: sql });
  return { rows: (data ?? []) as Row[], error: error?.message };
};

async function expense(note: string) {
  const { data } = await serviceDb()
    .from("expenses")
    .insert({ idempotency_key: randomUUID(), spent_on: "2020-01-02", category: "Gas", amount_paise: 12300, note })
    .select("id")
    .single()
    .throwOnError();
  return data!.id;
}

const changesOf = async (table: string) =>
  (await ownerDb.from("data_changes").select("*").eq("table_name", table).order("id", { ascending: false })).data ?? [];

describe("only the owner", () => {
  it("can use any part of it", async () => {
    for (const db of [managerDb, anonDb()]) {
      const calls = [
        db.rpc("owner_tables"),
        db.rpc("owner_rows", { p_table: "orders" }),
        db.rpc("owner_query", { p_sql: "select 1" }),
        db.rpc("owner_update_row", { p_table: "expenses", p_key: { id: randomUUID() }, p_values: { note: "x" } }),
        db.rpc("owner_delete_row", { p_table: "expenses", p_key: { id: randomUUID() } }),
      ];
      for (const { error } of await Promise.all(calls)) expect(error?.code).toBe("42501");
    }
    expect((await managerDb.from("data_changes").select("id")).data).toEqual([]);
  });
});

describe("a question", () => {
  it("is answered from every table, with India time", async () => {
    expect((await ask("select count(*)::int as dishes from menu_items;")).rows).toEqual([{ dishes: 47 }]);
    expect((await ask("select '2020-01-01T00:00:00Z'::timestamptz as at")).rows).toEqual([
      { at: "2020-01-01T05:30:00+05:30" },
    ]);
    // A table that row rules hide from everyone else.
    expect((await ask("select count(*) from rate_limits")).error).toBeUndefined();
  });

  it("works for every ready example", async () => {
    for (const { sql } of QUERY_EXAMPLES) expect((await ask(sql)).error, sql).toBeUndefined();
  });

  it("can never change anything", async () => {
    const id = await expense(`${PREFIX} untouched`);
    // Closes the brackets the question is put in, adds a statement of its own,
    // and opens them again, so that all of it is good SQL.
    const smuggle = (statement: string) =>
      `select 1) as asked) as answer; ${statement}; ` +
      `select json_agg(row_to_json(answer)) from (select * from (select 1`;
    const attempts: [sql: string, refused: RegExp][] = [
      [`delete from expenses where id = '${id}'`, /syntax error/],
      [`with gone as (delete from expenses returning *) select * from gone`, /WITH clause|read-only|permission denied/],
      [smuggle(`delete from expenses where true`), /read-only|permission denied/],
      [smuggle(`set transaction_read_only = off; delete from expenses where true`), /read-write|read-only|permission denied/],
      [smuggle(`set role service_role; delete from expenses where true`), /security-definer/],
      [`select set_config('role', 'service_role', true)`, /security-definer/],
      // A function anyone may call that writes.
      [`select public.write_activity('x', 'x', 'x', '{}')`, /read-only|permission denied/],
    ];
    for (const [sql, refused] of attempts) expect((await ask(sql)).error, sql).toMatch(refused);
    // The same trick with a harmless statement works, so the ones above were
    // stopped by what they tried to do, not by how they were written.
    expect((await ask(smuggle("select 2"))).error).toBeUndefined();
    const kept = await serviceDb().from("expenses").select("id").eq("id", id).maybeSingle();
    expect(kept.data?.id).toBe(id);
  });

  it("cannot read logins or passwords", async () => {
    expect((await ask("select * from auth.users")).error).toMatch(/permission denied/);
    expect((await ask("select * from storage.objects")).error).toMatch(/permission denied/);
  });
});

describe("editing", () => {
  it("changes a row, and keeps what was there", async () => {
    const id = await expense(`${PREFIX} before`);
    const { error } = await ownerDb.rpc("owner_update_row", {
      p_table: "expenses",
      p_key: { id },
      p_values: { note: `${PREFIX} after`, amount_paise: "45600", spent_on: "2020-01-03" },
    });
    expect(error).toBeNull();

    const row = await serviceDb().from("expenses").select("*").eq("id", id).single();
    expect(row.data).toMatchObject({ note: `${PREFIX} after`, amount_paise: 45600, spent_on: "2020-01-03", category: "Gas" });
    const [change] = await changesOf("expenses");
    expect(change).toMatchObject({ action: "update", actor_name: owner.name });
    expect((change!.old_row as Row).note).toBe(`${PREFIX} before`);
    expect((change!.new_row as Row).note).toBe(`${PREFIX} after`);
    const logged = await serviceDb().from("activity_logs").select("action").eq("actor_id", owner.id).eq("action", "data_changed");
    expect(logged.data!.length).toBeGreaterThan(0);
  });

  it("is refused for bills, staff and the record of what was done", async () => {
    for (const table of ["invoices", "staff", "activity_logs", "data_changes", "invoice_counters"]) {
      const key = table === "invoice_counters" ? { fy: "x" } : { id: owner.id };
      const update = await ownerDb.rpc("owner_update_row", { p_table: table, p_key: key, p_values: { full_name: "x" } });
      const remove = await ownerDb.rpc("owner_delete_row", { p_table: table, p_key: key });
      expect(update.error?.message, table).toBe("view_only");
      expect(remove.error?.message, table).toBe("view_only");
    }
  });

  it("needs the whole key and real columns", async () => {
    const id = await expense(`${PREFIX} key`);
    const tries = [
      { p_key: {}, p_values: { note: "x" } },
      { p_key: { category: "Gas" }, p_values: { note: "x" } },
      { p_key: { id }, p_values: {} },
      { p_key: { id }, p_values: { id: randomUUID() } },
      { p_key: { id }, p_values: { "note = ''; --": "x" } },
    ];
    for (const attempt of tries) {
      const { error } = await ownerDb.rpc("owner_update_row", { p_table: "expenses", ...attempt });
      expect(error?.message, JSON.stringify(attempt)).toBe("bad_request");
    }
    const none = await ownerDb.rpc("owner_delete_row", { p_table: "expenses", p_key: { id: randomUUID() } });
    expect(none.error?.message).toBe("not_found");
  });

  it("still obeys the rules an order has", async () => {
    const order = await createWebOrder(`${PREFIX} rules`, phone);
    const { error } = await ownerDb.rpc("owner_update_row", {
      p_table: "orders",
      p_key: { id: order.id },
      p_values: { total_paise: 1 },
    });
    expect(error?.message).toBe("order_is_fixed");
  });
});

describe("deleting", () => {
  it("first tells what goes with the row, then removes it and keeps all of it", async () => {
    const order = await createWebOrder(`${PREFIX} delete`, phone);
    await serviceDb().from("orders").update({ payment_status: "paid" }).eq("id", order.id).throwOnError();
    const exists = async () =>
      (await serviceDb().from("orders").select("id").eq("id", order.id)).data!.length === 1;

    const preview = await ownerDb.rpc("owner_delete_row", { p_table: "orders", p_key: { id: order.id }, p_preview: true });
    expect(preview.error).toBeNull();
    expect(preview.data).toEqual(
      expect.arrayContaining([
        { table: "order_items", action: "delete", rows: 1 },
        { table: "payments", action: "delete", rows: 1 },
        // The bill stays, no longer tied to an order.
        { table: "invoices", action: "update", rows: 1 },
      ]),
    );
    expect(await exists()).toBe(true);
    expect((await changesOf("orders")).some((change) => (change.old_row as Row).id === order.id)).toBe(false);

    const removed = await ownerDb.rpc("owner_delete_row", { p_table: "orders", p_key: { id: order.id } });
    expect(removed.error).toBeNull();
    expect(await exists()).toBe(false);
    const [change] = await changesOf("orders");
    expect((change!.old_row as Row).id).toBe(order.id);
    const items = await changesOf("order_items");
    expect(items.some((item) => (item.old_row as Row).order_id === order.id && item.change === change!.change)).toBe(true);
    // Nothing is noted once the screen has finished.
    const before = (await changesOf("expenses")).length;
    await serviceDb().from("expenses").delete().like("note", `${PREFIX}%`);
    expect((await changesOf("expenses")).length).toBe(before);
  });

  it("is stopped when other records need the row", async () => {
    const category = await serviceDb().from("menu_items").select("category_id").limit(1).single();
    const { error } = await ownerDb.rpc("owner_delete_row", {
      p_table: "categories",
      p_key: { id: category.data!.category_id },
    });
    expect(error?.code).toBe("23503");
  });
});

describe("a table page", () => {
  it("lists, searches and counts", async () => {
    const tables = (await ownerDb.rpc("owner_tables")).data as { name: string; rows: number; viewOnly: boolean }[];
    expect(tables.find((table) => table.name === "menu_items")).toMatchObject({ rows: 47, viewOnly: false });
    expect(tables.find((table) => table.name === "staff")?.viewOnly).toBe(true);

    const found = (await ownerDb.rpc("owner_rows", { p_table: "menu_items", p_search: "LOLLIPOP" })).data as {
      total: number;
      rows: Row[];
    };
    expect(found.total).toBeGreaterThan(0);
    expect(found.rows.every((row) => JSON.stringify(row).toLowerCase().includes("lollipop"))).toBe(true);
    const all = (await ownerDb.rpc("owner_rows", { p_table: "menu_items", p_offset: 40 })).data as { rows: Row[] };
    expect(all.rows).toHaveLength(7);
    expect((await ownerDb.rpc("owner_rows", { p_table: "pg_authid" })).error?.message).toBe("not_found");
  });

  it("opens one row of every table by its key", async () => {
    type Info = { name: string; rows: number; columns: { name: string; key: boolean }[] };
    const tables = (await ownerDb.rpc("owner_tables")).data as Info[];
    for (const table of tables.filter((t) => t.rows > 0)) {
      const page = await ownerDb.rpc("owner_rows", { p_table: table.name });
      const [first] = (page.data as { rows: Row[] }).rows;
      const key = Object.fromEntries(table.columns.filter((c) => c.key).map((c) => [c.name, first![c.name]]));
      const one = await ownerDb.rpc("owner_rows", { p_table: table.name, p_key: key as never });
      expect(one.error, `${table.name} ${JSON.stringify(key)}`).toBeNull();
    }
  });
});
