/**
 * Coupons, points, campaigns, attendance, reports and the newer roles.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempDish,
  createTempIngredient,
  createTempStaff,
  keepSettings,
  removeCoupons,
  removeCustomers,
  removeDishes,
  removeIngredients,
  removeOrders,
  removeStaff,
  serviceDb,
  setSetting,
  signedInDb,
  tempPhone,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const CODE = () => `T${randomUUID().slice(0, 8).toUpperCase()}`;

let owner: TempStaff;
let manager: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let keeper: TempStaff;
let dish: { id: string; name: string };
let restore: () => Promise<void>;
const phones: string[] = [];
const codes: string[] = [];
const ingredients: string[] = [];

const phone = () => {
  const made = tempPhone();
  phones.push(made);
  return made;
};

beforeAll(async () => {
  restore = await keepSettings(["opening_hours", "ordering_paused", "loyalty"]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  await setSetting("ordering_paused", false);
  await setSetting("loyalty", { enabled: true, points_per_100: 10, paise_per_point: 100, min_points: 5 });
  [owner, manager, cashier, kitchen, keeper] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("manager"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
    createTempStaff("store_keeper"),
  ]);
  dish = await createTempDish(100000);
});

afterAll(async () => {
  const db = serviceDb();
  await removeOrders(PREFIX);
  await db.from("expenses").delete().like("note", `${PREFIX}%`);
  await db.from("campaigns").delete().like("title", `${PREFIX}%`);
  await removeCoupons(codes);
  await removeIngredients(ingredients);
  await removeDishes([dish?.id].filter(Boolean));
  await removeCustomers(phones);
  await restore?.();
  await removeStaff([manager, cashier, kitchen, keeper, owner]);
});

async function coupon(values: Record<string, unknown>) {
  const code = CODE();
  codes.push(code);
  const db = await signedInDb(owner);
  const { error } = await db.from("coupons").insert({ code, kind: "percent", value: 10, ...values });
  expect(error).toBeNull();
  return code;
}

const order = (number: string, extra: Record<string, unknown> = {}) => ({
  idempotency_key: randomUUID(),
  type: "takeaway",
  name: `${PREFIX} guest`,
  phone: number,
  ...extra,
});

const place = (o: Record<string, unknown>, staff?: string) =>
  serviceDb().rpc("place_order", {
    p_order: o as never,
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 1 }] as never,
    p_staff_id: staff,
  });

const read = async (id: string) => (await serviceDb().from("orders").select("*").eq("id", id).single()).data!;

/** A paid counter order taken all the way to completed. */
async function completed(number: string) {
  const made = await place(order(number, { paid: true }), cashier.id);
  if (made.error) throw new Error(made.error.message);
  const id = (made.data as { id: string }).id;
  const db = await signedInDb(cashier);
  for (const to of ["preparing", "ready", "completed"] as const) {
    const moved = await db.rpc("change_order_status", { p_order_id: id, p_to: to });
    if (moved.error) throw new Error(moved.error.message);
  }
  return id;
}

const balance = async (number: string) => {
  const db = serviceDb();
  const customer = await db.from("customers").select("id").eq("phone", number).single();
  const rows = await db.from("loyalty_transactions").select("points").eq("customer_id", customer.data!.id);
  return rows.data!.reduce((sum, row) => sum + row.points, 0);
};

describe("coupons", () => {
  it("are worked out by the server, capped, and used once per phone", async () => {
    const code = await coupon({ value: 50, max_off_paise: 20000 });
    const number = phone();
    const made = await place(order(number, { coupon: code.toLowerCase() }));
    expect(made.error).toBeNull();
    const saved = await read((made.data as { id: string }).id);
    expect(saved).toMatchObject({ coupon_code: code, coupon_paise: 20000, discount_paise: 20000, total_paise: 80000 });

    expect((await place(order(number, { coupon: code }))).error?.message).toBe("bad_coupon");
    expect((await place(order(phone(), { coupon: "NOSUCHCODE" }))).error?.message).toBe("bad_coupon");
  });

  it("respect the smallest bill and the dates", async () => {
    const large = await coupon({ min_order_paise: 500000 });
    expect((await place(order(phone(), { coupon: large }))).error?.message).toBe("coupon_min");
    const old = await coupon({ ends_on: "2020-01-01" });
    expect((await place(order(phone(), { coupon: old }))).error?.message).toBe("bad_coupon");
  });

  it("give the last use to only one of two orders sent together", async () => {
    const code = await coupon({ max_uses: 1 });
    const results = await Promise.all([
      place(order(phone(), { coupon: code })),
      place(order(phone(), { coupon: code })),
    ]);
    expect(results.filter((result) => !result.error)).toHaveLength(1);
  });
});

describe("loyalty points", () => {
  async function verify(number: string) {
    const db = await signedInDb(cashier);
    const code = (await db.rpc("make_phone_code", { p_phone: number })).data!;
    const wrong = code === "000000" ? "111111" : "000000";
    expect((await db.rpc("check_phone_code", { p_phone: number, p_code: wrong })).data).toBe(false);
    expect((await db.rpc("check_phone_code", { p_phone: number, p_code: code })).data).toBe(true);
  }

  it("need a checked phone, and cannot be used twice", async () => {
    const number = phone();
    await completed(number);
    // ₹1,000 at 10 points for each ₹100.
    expect(await balance(number)).toBe(100);

    const unchecked = await place(order(number, { points: 100 }), cashier.id);
    expect(unchecked.error?.message).toBe("phone_not_verified");
    expect((await place(order(number, { points: 100 }))).error?.code).toBe("42501");

    await verify(number);
    const results = await Promise.all([
      place(order(number, { points: 100 }), cashier.id),
      place(order(number, { points: 100 }), cashier.id),
    ]);
    const good = results.filter((result) => !result.error);
    expect(good).toHaveLength(1);
    const saved = await read((good[0].data as { id: string }).id);
    expect(saved).toMatchObject({ points_used: 100, points_paise: 10000, total_paise: 90000 });
    expect(await balance(number)).toBe(0);

    // Cancelling gives them back.
    await (await signedInDb(cashier)).rpc("change_order_status", {
      p_order_id: saved.id,
      p_to: "cancelled",
      p_reason: "Left",
    });
    expect(await balance(number)).toBe(100);
    expect((await place(order(number, { points: 101 }), cashier.id)).error?.message).toBe("not_enough_points");
  });
});

describe("campaigns", () => {
  it("never reach a customer who did not agree, or who has stopped", async () => {
    const yes = phone();
    const no = phone();
    await place(order(yes, { marketing_ok: true }));
    await place(order(no));
    const db = await signedInDb(owner);
    const campaign = await db.from("campaigns").insert({ title: `${PREFIX} offer`, message: "Hello" }).select("id").single();
    const person = async (number: string) =>
      (await db.from("customers").select("id").eq("phone", number).single()).data!.id;
    const send = async (number: string) =>
      db.rpc("send_campaign_to", { p_campaign_id: campaign.data!.id, p_customer_id: await person(number) });

    expect((await send(no)).error?.message).toBe("no_permission");
    expect((await send(yes)).error).toBeNull();
    await db.from("customers").update({ marketing_ok: false, stopped_at: new Date().toISOString() }).eq("phone", yes);
    expect((await send(yes)).error?.message).toBe("no_permission");
    const sent = await db.from("campaign_sends").select("customer_id").eq("campaign_id", campaign.data!.id);
    expect(sent.data).toHaveLength(1);
  });

  it("lists only those who agreed, with what each has ordered", async () => {
    const [regular, unpaid, quiet, gone] = [phone(), phone(), phone(), phone()];
    await completed(regular);
    await completed(regular);
    await place(order(unpaid, { marketing_ok: true }));
    await completed(quiet);
    await place(order(gone, { marketing_ok: true }));
    await serviceDb().from("customers").update({ marketing_ok: true }).eq("phone", regular);
    await serviceDb().from("customers").update({ marketing_ok: false, stopped_at: new Date().toISOString() }).eq("phone", gone);

    const db = await signedInDb(owner);
    const listed = await db.rpc("marketing_audience");
    expect(listed.error).toBeNull();
    const mine = (listed.data ?? []).filter((row) => [regular, unpaid, quiet, gone].includes(row.phone));
    // Not the one who never agreed, and not the one who stopped.
    expect(mine.map((row) => row.phone).sort()).toEqual([regular, unpaid].sort());
    const paid = mine.find((row) => row.phone === regular)!;
    expect(paid.orders_all).toBe(2);
    expect(paid.orders_90).toBe(2);
    expect(paid.spend_paise).toBeGreaterThan(0);
    expect(paid.last_order).not.toBeNull();
    // An order that was never paid for does not count.
    expect(mine.find((row) => row.phone === unpaid)).toMatchObject({ orders_all: 0, orders_90: 0, spend_paise: 0, last_order: null });

    // Managers may see it. Counter and kitchen staff may not.
    expect((await (await signedInDb(manager)).rpc("marketing_audience")).error).toBeNull();
    for (const staff of [cashier, kitchen]) {
      expect((await (await signedInDb(staff)).rpc("marketing_audience")).error?.code).toBe("42501");
    }
  });
});

describe("reports", () => {
  type Report = {
    sales: { orders: number; total_paise: number; gst_paise: number };
    by_day: { total_paise: number }[];
    dishes: { name: string; quantity: number; total_paise: number }[];
    expenses: { category: string; total_paise: number }[];
    purchases_paise: number;
    purchases_by_day: { day: string; bills: number; total_paise: number }[];
    purchases: { day: string; name: string; unit: string; quantity: number; cost_paise: number }[];
    profit?: { profit_paise: number; expenses_paise: number; sales_paise: number; gst_paise: number; ingredients_paise: number; wastage_paise: number };
  };
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const report = async (member: TempStaff, channels?: string[]) => {
    const db = await signedInDb(member);
    return db.rpc("report", {
      p_from: `${today()}T00:00:00+05:30`,
      p_to: new Date(Date.now() + 1000).toISOString(),
      p_channels: channels,
    });
  };
  const expenses = (data: Report) => data.expenses.reduce((sum, row) => sum + row.total_paise, 0);

  it("add up paid orders and expenses, and keep profit for the owner", async () => {
    const before = (await report(owner)).data as unknown as Report;
    await completed(phone());
    // Not paid, so not a sale.
    await place(order(phone()));
    await (await signedInDb(owner))
      .from("expenses")
      .insert({ idempotency_key: randomUUID(), spent_on: today(), category: "Gas", amount_paise: 12345, note: PREFIX });
    const after = (await report(owner)).data as unknown as Report;

    expect(after.sales.total_paise - before.sales.total_paise).toBe(100000);
    expect(after.sales.orders - before.sales.orders).toBe(1);
    expect(expenses(after) - expenses(before)).toBe(12345);
    expect(after.by_day.reduce((sum, day) => sum + day.total_paise, 0)).toBe(after.sales.total_paise);
    expect(after.dishes.find((row) => row.name === dish.name)!.quantity).toBeGreaterThan(0);
    const p = after.profit!;
    // Stock counts once, when it is bought: using it takes nothing more off.
    expect(p.profit_paise).toBe(p.sales_paise - p.gst_paise - p.expenses_paise);

    const forManager = await report(manager);
    expect(forManager.error).toBeNull();
    expect((forManager.data as unknown as Report).profit).toBeUndefined();
    expect((await report(cashier)).error?.code).toBe("42501");
  });

  it("count inventory purchases as an expense, day by day, but not for one channel", async () => {
    const before = (await report(owner)).data as unknown as Report;
    const ingredient = await createTempIngredient();
    ingredients.push(ingredient.id);
    const bought = await (await signedInDb(keeper)).rpc("record_purchase", {
      p_purchase: {
        idempotency_key: randomUUID(),
        bought_on: today(),
        lines: [{ ingredient_id: ingredient.id, quantity: 5000, cost_paise: 40000 }],
      },
    });
    expect(bought.error).toBeNull();
    const after = (await report(owner)).data as unknown as Report;
    const thatDay = (data: Report) => data.purchases_by_day.find((row) => row.day === today())!;

    expect(after.purchases_paise - before.purchases_paise).toBe(40000);
    expect(expenses(after) - expenses(before)).toBe(40000);
    expect(after.expenses.find((row) => row.category === "Inventory purchases")!.total_paise).toBe(after.purchases_paise);
    expect(before.profit!.profit_paise - after.profit!.profit_paise).toBe(40000);
    expect(thatDay(after).total_paise - thatDay(before).total_paise).toBe(40000);
    expect(thatDay(after).bills - thatDay(before).bills).toBe(1);
    expect(after.purchases).toContainEqual({ day: today(), name: ingredient.name, unit: "kg", quantity: 5000, cost_paise: 40000 });

    const one = (await report(owner, ["takeaway"])).data as unknown as Report;
    expect([one.purchases, one.purchases_by_day, one.profit!.expenses_paise]).toEqual([[], [], 0]);
  });
});

describe("manager and store keeper", () => {
  it("lets the manager run the restaurant but not the staff accounts", async () => {
    const db = await signedInDb(manager);
    const price = await db.from("menu_items").update({ price_paise: 110000 }).eq("id", dish.id).select("id");
    expect(price.data).toHaveLength(1);
    expect((await db.from("orders").select("id").limit(1)).error).toBeNull();
    expect((await db.rpc("kitchen_orders")).error).toBeNull();
    expect((await db.from("staff").select("id")).data).toHaveLength(1);
    const forged = await db.from("staff").update({ role: "owner" }).eq("id", manager.id).select("id");
    expect(forged.data ?? []).toHaveLength(0);
    expect((await db.from("activity_logs").select("id")).data).toEqual([]);
    await serviceDb().from("menu_items").update({ price_paise: 100000 }).eq("id", dish.id);
  });

  it("keeps the store keeper to inventory", async () => {
    const db = await signedInDb(keeper);
    expect((await db.rpc("kitchen_orders")).error?.code).toBe("42501");
    const id = ((await place(order(phone()))).data as { id: string }).id;
    const moved = await db.rpc("change_order_status", { p_order_id: id, p_to: "accepted" });
    expect(moved.error?.code).toBe("42501");
    const price = await db.from("menu_items").update({ price_paise: 1 }).eq("id", dish.id).select("id");
    expect(price.data ?? []).toHaveLength(0);
    expect((await db.from("customers").select("id")).data).toEqual([]);
  });
});

describe("attendance", () => {
  it("records one shift at a time, and only a manager corrects it", async () => {
    const mine = await signedInDb(kitchen);
    expect((await mine.rpc("check_in")).error).toBeNull();
    expect((await mine.rpc("check_in")).error?.message).toBe("already_in");
    expect((await mine.rpc("check_out")).error).toBeNull();
    expect((await mine.rpc("check_out")).error?.message).toBe("not_in");

    const rows = await mine.from("attendance").select("id, staff_id");
    expect(rows.data!.every((row) => row.staff_id === kitchen.id)).toBe(true);
    const fix = {
      p_id: rows.data![0].id,
      p_in: new Date(Date.now() - 8 * 3_600_000).toISOString(),
      p_out: new Date(Date.now() - 1000).toISOString(),
    };
    expect((await mine.rpc("fix_attendance", fix)).error?.code).toBe("42501");
    expect((await (await signedInDb(manager)).rpc("fix_attendance", fix)).error).toBeNull();
    await serviceDb().from("activity_logs").delete().eq("entity_id", fix.p_id);
  });
});
