/**
 * Kitchen tickets that print by themselves: which orders are waiting, one printer
 * at a time, and nothing printed twice. Run these on a throwaway database.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTempDish, createTempStaff, removeCustomers, removeDishes, removeOrders, removeStaff, serviceDb, signedInDb, tempPhone, type TempStaff } from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;

let cashier: TempStaff;
let dish: { id: string };
const phones: string[] = [];

beforeAll(async () => {
  cashier = await createTempStaff("cashier");
  dish = await createTempDish(9000);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeCustomers(phones);
  await removeDishes([dish.id]);
  await removeStaff([cashier]);
});

const db = () => serviceDb();
const lines = () => [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 1 }] as never;

/** A counter order: it goes to the kitchen at once, so it is accepted. */
async function counterOrder() {
  const { data, error } = await db().rpc("place_order", {
    p_order: { idempotency_key: randomUUID(), type: "takeaway", name: `${PREFIX} guest`, payment_method: "shop" } as never,
    p_lines: lines(),
    p_staff_id: cashier.id,
  });
  if (error) throw new Error(error.message);
  return (data as unknown as { id: string }).id;
}

const waiting = async () => ((await db().rpc("kot_ready", { p_limit: 20 })).data ?? []).map((row) => row.id);

describe("kitchen tickets", () => {
  it("an accepted order is waiting, can be taken by one printer only, and is done once printed", async () => {
    const id = await counterOrder();
    expect(await waiting()).toContain(id);

    const first = await db().rpc("claim_kot", { p_order_id: id });
    expect(first.data).toBe(true);
    // A second printer asking at the same moment is turned away, and it is not offered again.
    expect((await db().rpc("claim_kot", { p_order_id: id })).data).toBe(false);
    expect(await waiting()).not.toContain(id);

    expect((await db().rpc("finish_kot", { p_order_id: id })).error).toBeNull();
    expect(await waiting()).not.toContain(id);
    expect((await db().rpc("claim_kot", { p_order_id: id })).data).toBe(false);
    const row = await db().from("kot_prints").select("printed_at, claimed_at").eq("order_id", id).single();
    expect(row.data!.printed_at).not.toBeNull();
    expect(row.data!.claimed_at).toBeNull();
  });

  it("a ticket taken by a printer that never finished is offered again after a minute", async () => {
    const id = await counterOrder();
    expect((await db().rpc("claim_kot", { p_order_id: id })).data).toBe(true);
    await db().from("kot_prints").update({ claimed_at: new Date(Date.now() - 90_000).toISOString() }).eq("order_id", id);
    expect(await waiting()).toContain(id);
    expect((await db().rpc("claim_kot", { p_order_id: id })).data).toBe(true);
  });

  it("a bill-only order, an old order and one still waiting for staff get no ticket", async () => {
    const billOnly = await db().rpc("place_bill_only", {
      p_order: { idempotency_key: randomUUID(), type: "takeaway", name: `${PREFIX} guest`, payment_method: "shop" } as never,
      p_lines: lines(),
      p_staff_id: cashier.id,
    });
    const billId = (billOnly.data as unknown as { id: string }).id;
    expect(await waiting()).not.toContain(billId);
    expect((await db().rpc("claim_kot", { p_order_id: billId })).data).toBe(false);

    const old = await counterOrder();
    await db().from("order_status_history").update({ created_at: new Date(Date.now() - 2 * 3_600_000).toISOString() }).eq("order_id", old);
    expect(await waiting()).not.toContain(old);

    // A website order starts as waiting, and is not printed until a person accepts it.
    const phone = tempPhone();
    phones.push(phone);
    const web = await db().rpc("place_order", {
      p_order: { idempotency_key: randomUUID(), type: "takeaway", name: `${PREFIX} web`, phone, payment_method: "shop" } as never,
      p_lines: lines(),
    });
    const webId = (web.data as unknown as { id: string }).id;
    expect(await waiting()).not.toContain(webId);
    expect((await db().rpc("claim_kot", { p_order_id: webId })).data).toBe(false);
  });

  it("an order whose slip came out of the counter's own printer is marked, so it is not printed again", async () => {
    const id = await counterOrder();
    expect((await db().rpc("finish_kot", { p_order_id: id })).error).toBeNull();
    expect(await waiting()).not.toContain(id);
  });

  it("only the website's own service may use these", async () => {
    const id = await counterOrder();
    const signed = await signedInDb(cashier);
    for (const call of [
      signed.rpc("kot_ready", { p_limit: 5 }),
      signed.rpc("claim_kot", { p_order_id: id }),
      signed.rpc("finish_kot", { p_order_id: id }),
    ]) {
      expect((await call).error?.code).toBe("42501");
    }
    expect((await signed.from("kot_prints").select("order_id")).data ?? []).toHaveLength(0);
  });
});
