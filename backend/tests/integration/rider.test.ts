/**
 * The delivery rider's own screen, as the database enforces it.
 * Run these on a throwaway database.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempDish,
  createTempStaff,
  keepSettings,
  removeDishes,
  removeOrders,
  removeStaff,
  serviceDb,
  setSetting,
  signedInDb,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const PHONE = "+919812345678";

type Db = Awaited<ReturnType<typeof signedInDb>>;
type Board = {
  orders: {
    id: string;
    status: string;
    due_paise: number;
    name: string | null;
    phone: string | null;
    note: string;
    mine: boolean;
    rider: string | null;
    items: { name: string; quantity: number }[];
  }[];
  delivered_today: number;
  cash_today_paise: number;
};

let owner: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let first: TempStaff;
let second: TempStaff;
let dish: { id: string };
let ownerDb: Db;
let cashierDb: Db;
let kitchenDb: Db;
let firstDb: Db;
let secondDb: Db;
let restore: () => Promise<void>;

beforeAll(async () => {
  restore = await keepSettings(["delivery"]);
  await setSetting("delivery", { lat: 19.1439, lng: 72.9928, radius_km: 3.5, charge_paise: 3000, cash: true });
  [owner, cashier, kitchen, first, second] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
    createTempStaff("rider"),
    createTempStaff("rider"),
  ]);
  [ownerDb, cashierDb, kitchenDb, firstDb, secondDb] = await Promise.all(
    [owner, cashier, kitchen, first, second].map(signedInDb),
  );
  dish = await createTempDish(9000);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeDishes([dish.id]);
  await removeStaff([owner, cashier, kitchen, first, second]);
  await restore();
});

/** A delivery to be paid in cash at the door, entered at the counter. */
async function delivery(): Promise<string> {
  const { data, error } = await serviceDb().rpc("place_order", {
    p_order: {
      idempotency_key: randomUUID(),
      type: "delivery",
      name: `${PREFIX} guest`,
      phone: PHONE,
      address: "1 Test Lane, Test Town",
      note: "Ring twice",
      payment_method: "shop",
    },
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 2 }],
    p_staff_id: cashier.id,
  });
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

const cook = async (id: string) => {
  for (const to of ["preparing", "ready"] as const) {
    const { error } = await cashierDb.rpc("change_order_status", { p_order_id: id, p_to: to });
    if (error) throw new Error(error.message);
  }
};

async function board(db: Db) {
  const { data, error } = await db.rpc("rider_orders");
  if (error) throw new Error(error.message);
  return data as unknown as Board;
}

const seen = async (db: Db, id: string) => (await board(db)).orders.find((order) => order.id === id);
const move = async (db: Db, id: string, to: "out_for_delivery" | "completed" | "cancelled") =>
  (await db.rpc("rider_move", { p_order_id: id, p_to: to })).error?.message;
const row = async (id: string) =>
  (await serviceDb().from("orders").select("status, payment_status").eq("id", id).single()).data!;

describe("a delivery nobody has taken", () => {
  it("is shown to every rider without the customer, and goes to the one who picks it up", async () => {
    const id = await delivery();
    expect(await seen(firstDb, id)).toMatchObject({
      status: "accepted",
      due_paise: 21000,
      name: null,
      phone: null,
      note: "",
      mine: false,
      items: [{ quantity: 2 }],
    });
    // Not before it is cooked.
    expect(await move(firstDb, id, "out_for_delivery")).toBe("invalid_status_change");
    await cook(id);

    expect(await move(firstDb, id, "out_for_delivery")).toBeUndefined();
    expect(await seen(firstDb, id)).toMatchObject({
      status: "out_for_delivery",
      mine: true,
      name: `${PREFIX} guest`,
      phone: PHONE,
      note: "Ring twice",
    });
    expect(await seen(secondDb, id)).toBeUndefined();
    expect(await move(secondDb, id, "completed")).toBe("not_yours");
    expect(await seen(ownerDb, id)).toMatchObject({ rider: first.name, phone: PHONE, mine: false });
  });

  it("can still be taken after the counter has sent it out", async () => {
    const id = await delivery();
    await cook(id);
    await cashierDb.rpc("change_order_status", { p_order_id: id, p_to: "out_for_delivery" });
    expect(await move(firstDb, id, "completed")).toBe("not_yours");
    expect(await move(firstDb, id, "out_for_delivery")).toBeUndefined();
    expect(await seen(firstDb, id)).toMatchObject({ status: "out_for_delivery", mine: true, phone: PHONE });
    expect(await move(secondDb, id, "out_for_delivery")).toBe("not_yours");
  });

  it("records the cash at the door as taken by the rider when delivered", async () => {
    const id = await delivery();
    await cook(id);
    expect(await move(firstDb, id, "out_for_delivery")).toBeUndefined();
    const before = await board(firstDb);

    expect(await move(firstDb, id, "completed")).toBeUndefined();
    expect(await row(id)).toEqual({ status: "completed", payment_status: "paid" });
    const payments = await serviceDb().from("payments").select("method, amount_paise, received_by").eq("order_id", id);
    expect(payments.data).toEqual([{ method: "cash", amount_paise: 21000, received_by: first.id }]);

    const after = await board(firstDb);
    expect(after.orders.find((order) => order.id === id)).toBeUndefined();
    expect(after.cash_today_paise - before.cash_today_paise).toBe(21000);
    expect(after.delivered_today - before.delivered_today).toBe(1);
  });
});

describe("a delivery the counter has given to someone", () => {
  it("is that rider's alone until it is given back to everyone", async () => {
    const id = await delivery();
    const riders = (await cashierDb.rpc("delivery_riders")).data!;
    expect(riders.map((rider) => rider.id)).toEqual(expect.arrayContaining([first.id, second.id]));

    expect((await cashierDb.rpc("assign_rider_login", { p_order_id: id, p_rider_id: second.id })).error).toBeNull();
    expect(await seen(firstDb, id)).toBeUndefined();
    expect(await seen(secondDb, id)).toMatchObject({ mine: true, phone: PHONE });

    // Someone outside, by name and number: no login sees it.
    await cashierDb.rpc("assign_rider", { p_order_id: id, p_name: "Outside rider", p_phone: PHONE });
    expect(await seen(firstDb, id)).toBeUndefined();
    expect(await seen(secondDb, id)).toBeUndefined();
    await cook(id);
    expect(await move(firstDb, id, "out_for_delivery")).toBe("not_yours");

    expect((await cashierDb.rpc("assign_rider_login", { p_order_id: id })).error).toBeNull();
    expect(await seen(firstDb, id)).toMatchObject({ mine: false, rider: null });
    // Only a rider with a login can be chosen.
    const wrong = await cashierDb.rpc("assign_rider_login", { p_order_id: id, p_rider_id: kitchen.id });
    expect(wrong.error?.message).toBe("not_found");
  });
});

describe("what the rider role cannot do", () => {
  it("reads no orders, addresses, payments or settings directly", async () => {
    await delivery();
    for (const table of ["orders", "order_items", "deliveries", "payments", "settings"] as const) {
      const { data } = await firstDb.from(table).select("*").limit(5);
      // Public settings are for every visitor.
      if (table === "settings") expect(data!.every((setting) => (setting as { is_public: boolean }).is_public)).toBe(true);
      else expect(data ?? [], table).toEqual([]);
    }
    expect((await firstDb.rpc("kitchen_orders")).error?.message).toBe("not_allowed");
    expect((await firstDb.rpc("delivery_riders")).data).toEqual([]);
  });

  it("changes nothing but its own picked up and delivered", async () => {
    const id = await delivery();
    for (const to of ["preparing", "cancelled"] as const) {
      const { error } = await firstDb.rpc("change_order_status", { p_order_id: id, p_to: to, p_reason: "Test" });
      expect(error?.message).toBe("not_allowed");
    }
    const cancel = await firstDb.rpc("cancel_order", { p_order_id: id, p_reason: "Test", p_waste: false });
    expect(cancel.error?.message).toBe("not_allowed");
    expect((await firstDb.rpc("mark_order_paid", { p_order_id: id })).error?.message).toBe("not_allowed");
    expect((await firstDb.rpc("assign_rider_login", { p_order_id: id, p_rider_id: first.id })).error?.message).toBe(
      "not_allowed",
    );
    expect(await move(firstDb, id, "cancelled")).toBe("not_allowed");
    expect(await row(id)).toEqual({ status: "accepted", payment_status: "unpaid" });
  });

  it("is a screen the cashier and kitchen do not have", async () => {
    for (const db of [cashierDb, kitchenDb]) {
      expect((await db.rpc("rider_orders")).error?.message).toBe("not_allowed");
    }
    const id = await delivery();
    await cook(id);
    expect(await move(cashierDb, id, "out_for_delivery")).toBe("not_allowed");
  });
});
