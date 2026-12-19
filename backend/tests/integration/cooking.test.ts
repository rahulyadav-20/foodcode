/** How long an order is to be cooked, and who may change it. */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempStaff,
  createWebOrder,
  removeOrders,
  removeStaff,
  serviceDb,
  signedInDb,
  type TempStaff,
} from "../support";

const NAME = `Test ${randomUUID().slice(0, 8)}`;

let owner: TempStaff;
let cook: TempStaff;
let cashier: TempStaff;

beforeAll(async () => {
  [owner, cook, cashier] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen"), createTempStaff("cashier")]);
});

afterAll(async () => {
  await removeOrders(NAME);
  await removeStaff([owner, cook, cashier]);
});

const saved = async (id: string) =>
  (await serviceDb().from("orders").select("cook_minutes, cooking_started_at").eq("id", id).single()).data!;

describe("cooking time", () => {
  it("is 10 minutes unless the cook changes it, before or while cooking", async () => {
    const order = await createWebOrder(NAME);
    const staff = await signedInDb(owner);
    const kitchen = await signedInDb(cook);
    const counter = await signedInDb(cashier);
    const change = (by: number, db = kitchen) => db.rpc("change_cook_time", { p_order_id: order.id, p_by: by });

    expect(await saved(order.id)).toEqual({ cook_minutes: 10, cooking_started_at: null });
    // Not the kitchen's yet.
    expect((await change(5)).error?.message).toBe("invalid_status_change");

    await staff.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" });
    expect((await change(5)).data).toBe(15);
    expect((await change(-5)).data).toBe(10);
    expect((await change(-60)).data).toBe(5);
    expect((await change(5)).data).toBe(10);
    expect((await change(5, counter)).error?.code).toBe("42501");
    expect((await change(0)).error?.message).toBe("bad_request");

    await kitchen.rpc("change_order_status", { p_order_id: order.id, p_to: "preparing" });
    const started = (await saved(order.id)).cooking_started_at!;
    expect(Math.abs(Date.now() - Date.parse(started))).toBeLessThan(60_000);
    expect((await change(5)).data).toBe(15);
    // The clock does not start again when the time is changed.
    expect((await saved(order.id)).cooking_started_at).toBe(started);
    const tickets = (await kitchen.rpc("kitchen_orders")).data as { id: string; cook_minutes: number; cooking_since: string }[];
    expect(tickets.find((ticket) => ticket.id === order.id)).toMatchObject({ cook_minutes: 15, cooking_since: started });

    // 18 minutes in, 3 late: five more means five more from now.
    await serviceDb()
      .from("orders")
      .update({ cooking_started_at: new Date(Date.now() - 18 * 60_000 + 5_000).toISOString() })
      .eq("id", order.id);
    expect((await change(5)).data).toBe(23);

    await kitchen.rpc("change_order_status", { p_order_id: order.id, p_to: "ready" });
    expect((await change(5)).error?.message).toBe("invalid_status_change");
  });
});
