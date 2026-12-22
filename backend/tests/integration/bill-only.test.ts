/**
 * A bill with no kitchen ticket (non-KOT): paid and finished on the spot, never
 * on the kitchen screen, but billed and taken off the stock like any order. Run
 * these on a throwaway database.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempDish,
  createTempIngredient,
  createTempStaff,
  createTempTable,
  keepSettings,
  removeDishes,
  removeIngredients,
  removeOrders,
  removeStaff,
  removeTables,
  serviceDb,
  setSetting,
  signedInDb,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;

let cashier: TempStaff;
let cook: TempStaff;
let dish: { id: string };
let ingredient: string;
let table: Awaited<ReturnType<typeof createTempTable>>;
let restore: () => Promise<void>;

beforeAll(async () => {
  restore = await keepSettings(["alerts_enabled"]);
  [cashier, cook] = await Promise.all([createTempStaff("cashier"), createTempStaff("kitchen")]);
  dish = await createTempDish(9000);
  ingredient = (await createTempIngredient()).id;
  const recipe = await serviceDb().from("recipes").insert({ item_id: dish.id, ingredient_id: ingredient, quantity: 100 });
  if (recipe.error) throw recipe.error;
  table = await createTempTable();
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeTables([table.id]);
  await removeIngredients([ingredient]);
  await removeDishes([dish.id]);
  await removeStaff([cashier, cook]);
  await restore();
});

type Placed = { id: string; order_no: number; total_paise: number; created: boolean };

const order = (extra: Record<string, unknown> = {}, key = randomUUID()) =>
  ({ idempotency_key: key, type: "takeaway", name: `${PREFIX} guest`, ...extra }) as never;
const lines = [{ type: "dish", id: "", sizeId: null, addonIds: [], qty: 2 }];
const billOnly = (extra: Record<string, unknown> = {}, staff: string | null = cashier.id, key = randomUUID()) =>
  serviceDb().rpc("place_bill_only", {
    p_order: order(extra, key),
    p_lines: lines.map((line) => ({ ...line, id: dish.id })) as never,
    p_staff_id: staff as string,
  });

const saved = async (id: string) =>
  (await serviceDb().from("orders").select("status, payment_status, no_kot, total_paise").eq("id", id).single()).data!;

describe("a bill only, with no kitchen ticket", () => {
  it("is paid and finished at once, billed, off the stock, and never in the kitchen", async () => {
    const { data, error } = await billOnly();
    expect(error).toBeNull();
    const placed = data as unknown as Placed;
    expect(placed).toMatchObject({ created: true, total_paise: 18000 });

    expect(await saved(placed.id)).toEqual({ status: "completed", payment_status: "paid", no_kot: true, total_paise: 18000 });

    // It has a bill, which is how it counts in the day's sales.
    const invoice = await serviceDb().from("invoices").select("number").eq("order_id", placed.id);
    expect(invoice.data).toHaveLength(1);

    // Two plates, 100 each, came off the stock once.
    const stock = await serviceDb().from("stock_movements").select("quantity").eq("order_id", placed.id);
    expect(stock.data!.map((row) => Number(row.quantity))).toEqual([-200]);

    // Accepted, then finished: it was never cooked, so no cooking time is counted.
    const history = await serviceDb().from("order_status_history").select("to_status").eq("order_id", placed.id).order("id");
    expect(history.data!.map((row) => row.to_status)).toEqual(["waiting", "accepted", "completed"]);

    const kitchen = await signedInDb(cook);
    const tickets = (await kitchen.rpc("kitchen_orders")).data as { id: string }[];
    expect(tickets.some((ticket) => ticket.id === placed.id)).toBe(false);

    // The same tap sent twice finds the same bill.
    const key = randomUUID();
    const first = (await billOnly({}, cashier.id, key)).data as unknown as Placed;
    const again = (await billOnly({}, cashier.id, key)).data as unknown as Placed;
    expect(again).toMatchObject({ id: first.id, created: false });
    expect(await saved(first.id)).toMatchObject({ status: "completed", no_kot: true });
  });

  it("sends no 'we are preparing it' message, though a cooked order does", async () => {
    await setSetting("alerts_enabled", true);
    const phone = `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
    const bill = (await billOnly({ phone })).data as unknown as Placed;
    const cooked = (
      await serviceDb().rpc("place_order", {
        p_order: order({ phone, paid: true }),
        p_lines: lines.map((line) => ({ ...line, id: dish.id })) as never,
        p_staff_id: cashier.id,
      })
    ).data as unknown as Placed;
    const events = async (id: string) =>
      (await serviceDb().from("notifications").select("event").eq("order_id", id)).data!.map((row) => row.event);
    expect(await events(cooked.id)).toEqual(["order_accepted"]);
    expect(await events(bill.id)).toEqual([]);
    await setSetting("alerts_enabled", false);
    await serviceDb().from("customers").delete().eq("phone", phone);
  });

  it("is for walk-in and phone sales by a cashier, manager or owner, and nothing else", async () => {
    // A table's order, an app's order and delivery are cooked, so they have a ticket.
    expect((await billOnly({ table_code: table.code, type: "dine_in" })).error?.message).toBe("not_allowed");
    expect((await billOnly({ app: "swiggy", app_ref: "123456", app_total_paise: 18000 })).error?.message).toBe("not_allowed");
    expect((await billOnly({ type: "delivery" })).error?.message).toBe("not_allowed");
    // The website cannot ask for it, and neither can the kitchen.
    expect((await billOnly({}, null)).error?.message).toBe("not_allowed");
    expect((await billOnly({}, cook.id)).error?.message).toBe("not_allowed");
    // A signed-in staff member cannot call it directly either.
    const counter = await signedInDb(cashier);
    const direct = await counter.rpc("place_bill_only", { p_order: order(), p_lines: [], p_staff_id: cashier.id });
    expect(direct.error?.code).toBe("42501");
  });

  it("leaves the rules for a cooked order as they were", async () => {
    // A normal counter order is accepted, and may not jump to completed.
    const normal = (
      await serviceDb().rpc("place_order", {
        p_order: order({ paid: true }),
        p_lines: lines.map((line) => ({ ...line, id: dish.id })) as never,
        p_staff_id: cashier.id,
      })
    ).data as unknown as Placed;
    expect(await saved(normal.id)).toMatchObject({ status: "accepted", no_kot: false });
    const counter = await signedInDb(cashier);
    const jump = await counter.rpc("change_order_status", { p_order_id: normal.id, p_to: "completed" });
    expect(jump.error?.message).toBe("invalid_status_change");
    // Nor can anyone, even with full rights, mark an order as having no ticket, or skip the kitchen by hand.
    expect((await serviceDb().from("orders").update({ status: "completed" }).eq("id", normal.id)).error?.message).toBe("invalid_status_change");
    expect((await serviceDb().from("orders").update({ no_kot: true }).eq("id", normal.id)).error?.message).toBe("order_is_fixed");
    // And a finished bill-only order stays fixed.
    const finished = (await billOnly()).data as unknown as Placed;
    expect((await serviceDb().from("orders").update({ no_kot: false }).eq("id", finished.id)).error?.message).toBe("order_is_fixed");

    // The normal route still reaches the kitchen screen.
    const kitchen = await signedInDb(cook);
    const tickets = (await kitchen.rpc("kitchen_orders")).data as { id: string }[];
    expect(tickets.some((ticket) => ticket.id === normal.id)).toBe(true);
  });
});
