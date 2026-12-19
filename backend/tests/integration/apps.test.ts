/**
 * Swiggy, Zomato and Toing orders typed in by staff, what each app keeps from
 * them, and reports by where an order came from. Run these on a throwaway
 * database.
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempDish,
  createTempIngredient,
  createTempStaff,
  keepSettings,
  removeDishes,
  removeIngredients,
  removeOrders,
  removeStaff,
  serviceDb,
  setSetting,
  signedInDb,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const ref = () => `${randomInt(100_000_000, 999_999_999)}`;

/** As on the restaurant's Swiggy and Toing payout screens. Zomato's are not known. */
const RATES = {
  gst: 500,
  fee_tax: 1800,
  tds: 10,
  swiggy: { commission: 2600, on: "order", payment_fee: 0 },
  toing: { commission: 1500, on: "item", payment_fee: 200 },
  zomato: null,
};

let cashier: TempStaff;
let owner: TempStaff;
let kitchen: TempStaff;
let dish: { id: string };
let ingredient: string;
let cashierDb: Awaited<ReturnType<typeof signedInDb>>;
let ownerDb: Awaited<ReturnType<typeof signedInDb>>;
let restore: () => Promise<void>;

beforeAll(async () => {
  restore = await keepSettings(["app_rates"]);
  await setSetting("app_rates", RATES);
  [cashier, owner, kitchen] = await Promise.all([
    createTempStaff("cashier"),
    createTempStaff("owner"),
    createTempStaff("kitchen"),
  ]);
  [cashierDb, ownerDb] = await Promise.all([signedInDb(cashier), signedInDb(owner)]);
  dish = await createTempDish(9000);
  ingredient = (await createTempIngredient()).id;
  const recipe = await serviceDb().from("recipes").insert({ item_id: dish.id, ingredient_id: ingredient, quantity: 100 });
  if (recipe.error) throw recipe.error;
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeIngredients([ingredient]);
  await removeDishes([dish.id]);
  await removeStaff([cashier, owner, kitchen]);
  await restore();
});

type Placed = { id: string; order_no: number; total_paise: number; created: boolean; payout_paise: number | null };

function place(extra: Record<string, unknown> = {}, staff: string | undefined = cashier.id, key = randomUUID()) {
  return serviceDb().rpc("place_order", {
    p_order: {
      idempotency_key: key,
      type: "takeaway",
      name: `${PREFIX} guest`,
      app: "zomato",
      app_ref: ref(),
      // What the app shows for the order.
      app_total_paise: 18000,
      ...extra,
    } as never,
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 2 }] as never,
    p_staff_id: staff,
  });
}

async function placed(extra: Record<string, unknown> = {}) {
  const { data, error } = await place(extra);
  if (error) throw new Error(error.message);
  return data as unknown as Placed;
}

const orderRow = async (id: string) =>
  (
    await serviceDb()
      .from("orders")
      .select("status, payment_status, app, subtotal_paise, discount_paise, total_paise, gst_paise, customer_phone, app_payout")
      .eq("id", id)
      .single()
  ).data!;
const used = async (id: string) =>
  (await serviceDb().from("stock_movements").select("quantity").eq("order_id", id)).data!.map((row) => Number(row.quantity));

type Channel = {
  channel: string;
  orders: number;
  total_paise: number;
  gst_paise: number;
  commission_paise: number;
  payment_fee_paise: number;
  fee_tax_paise: number;
  tds_paise: number;
  received_paise: number;
  unknown: number;
};
type Report = {
  filtered: boolean;
  sales: { orders: number; total_paise: number; app_gst_paise: number; app_fees_paise: number; received_paise: number };
  channels: Channel[];
  by_type: { type: string; source: string; orders: number }[];
  dishes: { name: string; quantity: number }[];
  expenses: { total_paise: number }[];
  money: { cash_paise: number; upi_paise: number };
  profit: { profit_paise: number; expenses_paise: number };
};

async function report(channels?: string[]) {
  const { data, error } = await ownerDb.rpc("report", {
    p_from: new Date(Date.now() - 3_600_000).toISOString(),
    p_to: new Date(Date.now() + 60_000).toISOString(),
    ...(channels ? { p_channels: channels } : {}),
  });
  if (error) throw new Error(error.message);
  return data as unknown as Report;
}
const channel = (data: Report, name: string) =>
  data.channels.find((row) => row.channel === name) ?? {
    channel: name,
    orders: 0,
    total_paise: 0,
    gst_paise: 0,
    commission_paise: 0,
    payment_fee_paise: 0,
    fee_tax_paise: 0,
    tds_paise: 0,
    received_paise: 0,
    unknown: 0,
  };

describe("an order typed in from a delivery app", () => {
  it("goes to the kitchen, takes stock and is paid through the app, with no GST and no bill", async () => {
    const appRef = ref();
    const order = await placed({ app_ref: appRef, phone: "+919000000001" });
    expect(await orderRow(order.id)).toMatchObject({
      status: "accepted",
      payment_status: "paid",
      app: "zomato",
      total_paise: 18000,
      gst_paise: 0,
      // The app's customers are not on our lists.
      customer_phone: null,
    });
    expect(await used(order.id)).toEqual([-200]);
    const payments = await serviceDb().from("payments").select("method, amount_paise").eq("order_id", order.id);
    expect(payments.data).toEqual([{ method: "app", amount_paise: 18000 }]);
    const invoices = await serviceDb().from("invoices").select("id").eq("order_id", order.id);
    expect(invoices.data).toEqual([]);

    const db = await signedInDb(kitchen);
    const tickets = (await db.rpc("kitchen_orders")).data as { id: string; app: string; app_ref: string }[];
    expect(tickets.find((ticket) => ticket.id === order.id)).toMatchObject({ app: "zomato", app_ref: appRef });
  });

  it("works out what Swiggy and Toing pay, to the paisa of their own screens", async () => {
    const swiggy = await placed({ app: "swiggy", app_total_paise: 37590 });
    expect(swiggy.payout_paise).toBe(24232);
    expect((await orderRow(swiggy.id)).app_payout).toEqual({
      item_total: 35800,
      gst: 1790,
      commission: 9773,
      payment_fee: 0,
      fee_tax: 1759,
      tds: 36,
      payout: 24232,
    });

    const toing = await placed({ app: "toing", app_total_paise: 32525 });
    expect(toing.payout_paise).toBe(24731);
    expect((await orderRow(toing.id)).app_payout).toEqual({
      item_total: 30976,
      gst: 1549,
      commission: 4646,
      payment_fee: 620,
      fee_tax: 948,
      tds: 31,
      payout: 24731,
    });
  });

  it("works out a large order too", async () => {
    const big = await placed({ app: "swiggy", app_total_paise: 9_000_000 });
    expect((await orderRow(big.id)).app_payout).toMatchObject({ commission: 2_340_000, payout: 5_801_658 });
  });

  it("does not guess what an app with no rates pays, and leaves old orders alone when rates change", async () => {
    const zomato = await placed();
    expect(zomato.payout_paise).toBeNull();
    expect((await orderRow(zomato.id)).app_payout).toBeNull();

    const before = await placed({ app: "toing", app_total_paise: 32525 });
    await setSetting("app_rates", { ...RATES, toing: { commission: 3000, on: "item", payment_fee: 0 } });
    const after = await placed({ app: "toing", app_total_paise: 32525 });
    await setSetting("app_rates", RATES);
    expect((await orderRow(before.id)).app_payout).toMatchObject({ payout: 24731 });
    expect(after.payout_paise).toBeLessThan(24731);

    const changed = await serviceDb().from("orders").update({ app_payout: { payout: 1 } }).eq("id", before.id);
    expect(changed.error?.message).toBe("order_is_fixed");
  });

  it("keeps the app's amount when it differs from the menu", async () => {
    const higher = await placed({ app: "swiggy", app_total_paise: 21000 });
    expect(await orderRow(higher.id)).toMatchObject({ subtotal_paise: 18000, total_paise: 21000, discount_paise: 0 });
    const lower = await placed({ app: "swiggy", app_total_paise: 15000 });
    expect(await orderRow(lower.id)).toMatchObject({ subtotal_paise: 18000, total_paise: 15000, discount_paise: 0 });
  });

  it("cannot be entered twice, but can be typed again once cancelled", async () => {
    const appRef = ref();
    const key = randomUUID();
    const first = await place({ app_ref: appRef }, cashier.id, key);
    const again = await place({ app_ref: appRef }, cashier.id, key);
    expect((again.data as unknown as Placed).created).toBe(false);
    expect((await place({ app_ref: appRef })).error?.message).toBe("app_ref_used");
    // The same number in another app is another order.
    expect((await place({ app_ref: appRef, app: "swiggy" })).error).toBeNull();

    const cancel = await cashierDb.rpc("cancel_order", {
      p_order_id: (first.data as unknown as Placed).id,
      p_reason: "The app cancelled it",
      p_waste: false,
    });
    expect(cancel.error).toBeNull();
    expect((await place({ app_ref: appRef })).error).toBeNull();
  });

  it("is refused without its number or amount, from the public, or with a discount", async () => {
    expect((await place({ app_ref: "  " })).error?.message).toBe("app_ref_required");
    expect((await place({ app: "other" })).error?.message).toBe("bad_request");
    expect((await place({ discount_paise: 100 })).error?.message).toBe("bad_discount");
    expect((await place({ app_total_paise: null })).error?.message).toBe("app_amount_required");
    expect((await place({ app_total_paise: 0 })).error?.message).toBe("bad_amount");
    // No staff member means a website visitor.
    const visitor = await serviceDb().rpc("place_order", {
      p_order: { idempotency_key: randomUUID(), type: "takeaway", app: "zomato", app_ref: ref(), name: PREFIX } as never,
      p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 1 }] as never,
    });
    expect(visitor.error?.message).toBe("not_allowed");
  });

  it("stays out of the cash drawer and UPI totals, refunds and bills", async () => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const totals = async () => (await cashierDb.rpc("day_totals", { p_day: today })).data as Record<string, number>;
    const before = await totals();
    const order = await placed();
    const after = await totals();
    expect([after.cash_paise, after.upi_paise]).toEqual([before.cash_paise, before.upi_paise]);

    const bill = await cashierDb.rpc("issue_invoice", { p_order_id: order.id });
    expect(bill.error?.message).toBe("app_bill");
    const refund = await cashierDb.rpc("record_refund", {
      p_order_id: order.id,
      p_method: "cash",
      p_amount: 100,
      p_reference: "",
      p_reason: "Test",
      p_key: randomUUID(),
    });
    expect(refund.error?.message).toBe("app_refund");
  });
});

describe("reports by where the order came from", () => {
  it("show what is left of each app's orders", async () => {
    const before = await report();
    await placed({ app: "swiggy", app_total_paise: 37590 });
    await placed({ app: "toing", app_total_paise: 32525 });
    await placed();
    const after = await report();

    const added = (name: string, key: Exclude<keyof Channel, "channel">) =>
      channel(after, name)[key] - channel(before, name)[key];
    expect(added("swiggy", "total_paise")).toBe(37590);
    expect(added("swiggy", "gst_paise")).toBe(1790);
    expect(added("swiggy", "commission_paise")).toBe(9773);
    expect(added("swiggy", "fee_tax_paise")).toBe(1759);
    expect(added("swiggy", "tds_paise")).toBe(36);
    expect(added("swiggy", "received_paise")).toBe(24232);
    expect(added("toing", "payment_fee_paise")).toBe(620);
    expect(added("toing", "received_paise")).toBe(24731);
    // Zomato has no rates, so its order is counted as unknown.
    expect(added("zomato", "unknown")).toBe(1);
    expect(after.filtered).toBe(false);
    expect(after.sales.received_paise - before.sales.received_paise).toBe(24232 + 24731 + 18000);
    expect(after.by_type.find((row) => row.source === "toing")?.orders).toBeGreaterThan(0);
    // The GST the app keeps is not profit, and neither are its fees.
    expect(after.profit.profit_paise - before.profit.profit_paise).toBeLessThan(24232 + 24731 + 18000 + 1);
  });

  it("can be asked for some of them only", async () => {
    // A counter takeaway is not an app order.
    const counter = await serviceDb().rpc("place_order", {
      p_order: { idempotency_key: randomUUID(), type: "takeaway", name: `${PREFIX} guest`, paid: true, pay_method: "cash" },
      p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 1 }],
      p_staff_id: cashier.id,
    });
    expect(counter.error).toBeNull();
    const all = await report();

    const apps = await report(["swiggy", "toing"]);
    expect(apps.filtered).toBe(true);
    expect(apps.channels.map((row) => row.channel)).toEqual(["swiggy", "toing"]);
    expect(apps.sales.total_paise).toBe(channel(all, "swiggy").total_paise + channel(all, "toing").total_paise);
    expect(apps.sales.received_paise).toBe(channel(all, "swiggy").received_paise + channel(all, "toing").received_paise);
    expect([apps.money.cash_paise, apps.money.upi_paise]).toEqual([0, 0]);
    // Rent and gas belong to no channel.
    expect(apps.profit.expenses_paise).toBe(0);

    const takeaway = await report(["takeaway"]);
    expect(takeaway.channels.map((row) => row.channel)).toEqual(["takeaway"]);
    expect(takeaway.by_type.every((row) => row.source === "pos" || row.source === "web")).toBe(true);
    expect(takeaway.money.cash_paise).toBeGreaterThanOrEqual(9000);

    const none = await report(["delivery"]);
    expect(none.sales.orders).toBe(channel(all, "delivery").orders);
  });

  it("are not for the cashier", async () => {
    const refused = await cashierDb.rpc("report", {
      p_from: new Date(Date.now() - 3_600_000).toISOString(),
      p_to: new Date().toISOString(),
      p_channels: ["swiggy"],
    });
    expect(refused.error).not.toBeNull();
    const rates = await (await signedInDb(kitchen)).from("settings").select("value").eq("key", "app_rates");
    expect(rates.data).toEqual([]);
  });
});
