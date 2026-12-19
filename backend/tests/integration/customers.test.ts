/**
 * Customer profiles, the restaurant's day ending at 3 am, and the error list, as
 * the database enforces them.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

let owner: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let ownerDb: Awaited<ReturnType<typeof signedInDb>>;
let cashierDb: Awaited<ReturnType<typeof signedInDb>>;
let kitchenDb: Awaited<ReturnType<typeof signedInDb>>;

beforeAll(async () => {
  [owner, cashier, kitchen] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
  ]);
  [ownerDb, cashierDb, kitchenDb] = await Promise.all([signedInDb(owner), signedInDb(cashier), signedInDb(kitchen)]);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeCustomers([phone]);
  await removeStaff([cashier, kitchen, owner]);
});

/** Marks an order paid at a moment. The database records the money itself. */
async function pay(order: { id: string }, at: string) {
  await serviceDb().from("orders").update({ payment_status: "paid", paid_at: at }).eq("id", order.id).throwOnError();
}

describe("the restaurant's day", () => {
  it("ends at 3 in the morning", async () => {
    const day = async (at: string) => (await ownerDb.rpc("business_date", { p_at: at })).data;
    // 1.30 am and 2.59 am belong to the evening before; 3 am starts a new day.
    expect(await day("2020-03-10T20:00:00Z")).toBe("2020-03-10");
    expect(await day("2020-03-10T21:29:00Z")).toBe("2020-03-10");
    expect(await day("2020-03-10T21:30:00Z")).toBe("2020-03-11");
  });

  it("counts money taken after midnight with the evening", async () => {
    const order = await createWebOrder(`${PREFIX} late`, tempPhone());
    await pay(order, "2020-03-10T20:00:00Z");

    const totals = async (p_day: string) =>
      (await cashierDb.rpc("day_totals", { p_day })).data as { cash_paise: number; payments: number };
    expect(await totals("2020-03-10")).toMatchObject({ cash_paise: order.total_paise, payments: 1 });
    expect(await totals("2020-03-11")).toMatchObject({ cash_paise: 0, payments: 0 });

    const { data, error } = await ownerDb.rpc("report", {
      p_from: "2020-03-09T21:30:00Z",
      p_to: "2020-03-10T21:29:59Z",
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      sales: { orders: 1, total_paise: order.total_paise },
      by_day: [{ day: "2020-03-10", orders: 1, total_paise: order.total_paise }],
      by_hour: [{ hour: 1, orders: 1 }],
    });
  });
});

describe("customer profiles", () => {
  it("count paid orders only, and take refunds off", async () => {
    const [first] = [await createWebOrder(`${PREFIX} one`, phone), await createWebOrder(`${PREFIX} two`, phone)];
    const profile = async () => (await cashierDb.rpc("customer_list", { p_phone: phone })).data;
    expect(await profile()).toMatchObject([{ phone, orders: 0, spend_paise: 0 }]);

    await pay(first, new Date().toISOString());
    expect(await profile()).toMatchObject([{ orders: 1, spend_paise: first.total_paise }]);

    await serviceDb()
      .from("refunds")
      .insert({ order_id: first.id, method: "cash", amount_paise: 1000, reason: "Test", request_key: randomUUID() })
      .throwOnError();
    expect(await profile()).toMatchObject([{ orders: 1, spend_paise: first.total_paise - 1000 }]);
  });

  it("are found by name or part of the number", async () => {
    for (const p_search of [`${PREFIX} two`, phone.slice(-6), `${phone.slice(3, 8)} ${phone.slice(8)}`]) {
      const { data } = await cashierDb.rpc("customer_list", { p_search });
      expect(data?.map((row) => row.phone), p_search).toContain(phone);
    }
  });

  it("warn the kitchen of an allergy and tell it nothing else", async () => {
    const saved = await cashierDb.rpc("save_customer_notes", {
      p_phone: phone,
      p_allergies: "  Peanuts ",
      p_notes: "Likes the corner seat",
    });
    expect(saved.error).toBeNull();

    const order = await createWebOrder(`${PREFIX} cook`, phone);
    await pay(order, new Date().toISOString());
    await serviceDb().from("orders").update({ status: "accepted" }).eq("id", order.id).throwOnError();

    const { data } = await kitchenDb.rpc("kitchen_orders");
    const mine = (data as unknown as Record<string, unknown>[]).find((row) => row.id === order.id);
    expect(mine?.allergy).toBe("Peanuts");
    const sent = JSON.stringify(mine);
    expect(sent).not.toContain(phone.slice(3));
    expect(sent).not.toContain("corner seat");
  });

  it("are closed to the kitchen and to visitors", async () => {
    for (const db of [kitchenDb, anonDb()]) {
      expect((await db.rpc("customer_list", {})).error?.code).toBe("42501");
      const saved = await db.rpc("save_customer_notes", { p_phone: phone, p_allergies: "", p_notes: "" });
      expect(saved.error?.code).toBe("42501");
    }
    expect((await kitchenDb.from("customers").select("phone")).data).toEqual([]);
  });
});

describe("the error list", () => {
  it("is for the owner alone, is written by the server only, and forgets old ones", async () => {
    const path = `/test/${randomUUID()}`;
    const db = serviceDb();
    await db.from("app_errors").insert({ path, message: "old", at: "2020-01-01T00:00:00Z" }).throwOnError();
    await db.from("app_errors").insert({ path, message: "new" }).throwOnError();

    const seen = await ownerDb.from("app_errors").select("message").eq("path", path);
    expect(seen.data).toEqual([{ message: "new" }]);
    expect((await cashierDb.from("app_errors").select("message").eq("path", path)).data).toEqual([]);
    expect((await anonDb().from("app_errors").select("message")).error?.code).toBe("42501");
    expect((await ownerDb.from("app_errors").insert({ path, message: "forged" })).error?.code).toBe("42501");
    await db.from("app_errors").delete().eq("path", path);
  });
});
