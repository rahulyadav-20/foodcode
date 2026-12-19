/**
 * Money, bills, delivery and message rules, as the database enforces them.
 * Bills can never be deleted, so run these on a throwaway database.
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  anonDb,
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
const utr = () => String(randomInt(100_000_000_000, 999_999_999_999));

let owner: TempStaff;
let manager: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let dish: { id: string };
let restore: () => Promise<void>;
let ownerDb: Awaited<ReturnType<typeof signedInDb>>;
let cashierDb: Awaited<ReturnType<typeof signedInDb>>;

beforeAll(async () => {
  restore = await keepSettings([
    "opening_hours", "delivery", "delivery_paused", "upi_vpa", "upi_payee_name", "alerts_enabled", "alert_numbers",
  ]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  await setSetting("upi_vpa", "test@upi");
  await setSetting("upi_payee_name", "Test Payee");
  await setSetting("alerts_enabled", false);
  [owner, manager, cashier, kitchen] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("manager"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
  ]);
  [ownerDb, cashierDb] = await Promise.all([signedInDb(owner), signedInDb(cashier)]);
  dish = await createTempDish(9000);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeDishes([dish?.id].filter(Boolean));
  await restore?.();
  await removeStaff([manager, cashier, kitchen, owner]);
});

type Placed = { id: string; token: string; total_paise: number };

async function place(extra: Record<string, unknown> = {}, qty = 2, staff?: string) {
  return serviceDb().rpc("place_order", {
    p_order: {
      idempotency_key: randomUUID(),
      type: "takeaway",
      name: `${PREFIX} guest`,
      phone: "+919000000001",
      ...extra,
    } as never,
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty }] as never,
    p_staff_id: staff,
  });
}

async function placed(extra: Record<string, unknown> = {}, qty = 2, staff?: string) {
  const { data, error } = await place(extra, qty, staff);
  if (error) throw new Error(error.message);
  return data as unknown as Placed;
}

const orderRow = async (id: string) =>
  (await serviceDb().from("orders").select("status, payment_status, utr, via_whatsapp").eq("id", id).single()).data!;
const paymentsOf = async (id: string) =>
  (await serviceDb().from("payments").select("method, amount_paise, utr").eq("order_id", id).order("received_at")).data!;
const invoiceOf = async (id: string) =>
  (await serviceDb().from("invoices").select("*").eq("order_id", id).maybeSingle()).data;

describe("UPI payment", () => {
  it("keeps the order out of the kitchen until staff confirm the money", async () => {
    const order = await placed({ payment_method: "upi" });
    expect((await orderRow(order.id)).status).toBe("payment_pending");
    const accept = () => cashierDb.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" });
    expect((await accept()).error?.message).toBe("not_paid");

    const number = utr();
    expect((await serviceDb().rpc("submit_utr", { p_token: order.token, p_utr: number })).error).toBeNull();
    // Saying you paid changes nothing.
    expect(await orderRow(order.id)).toMatchObject({ payment_status: "unpaid", utr: number });
    expect((await accept()).error?.message).toBe("not_paid");

    expect((await cashierDb.rpc("mark_order_paid", { p_order_id: order.id })).error).toBeNull();
    expect(await paymentsOf(order.id)).toEqual([{ method: "upi", amount_paise: 18000, utr: number }]);
    expect((await accept()).error).toBeNull();
  });

  it("refuses one reference number for two orders", async () => {
    const [first, second] = [await placed({ payment_method: "upi" }), await placed({ payment_method: "upi" })];
    const [mistake, real] = [utr(), utr()];
    const submit = (token: string, number: string) => serviceDb().rpc("submit_utr", { p_token: token, p_utr: number });
    expect((await submit(first.token, mistake)).error).toBeNull();
    expect((await submit(second.token, mistake)).error?.message).toBe("utr_used");
    expect((await submit(second.token, "12345")).error?.message).toBe("bad_utr");
    // The first customer corrects a mistake, which frees the number.
    expect((await submit(first.token, real)).error).toBeNull();
    expect((await submit(second.token, mistake)).error).toBeNull();
    expect((await submit(second.token, real)).error?.message).toBe("utr_used");

    await cashierDb.rpc("mark_order_paid", { p_order_id: first.id });
    const staffTry = await cashierDb.rpc("record_payment", { p_order_id: second.id, p_method: "upi", p_utr: real });
    expect(staffTry.error?.message).toBe("utr_used");
    expect((await submit(first.token, utr())).error?.message).toBe("cannot_take_payment");
  });

  it("can be called only by the server, never a visitor", async () => {
    const order = await placed({ payment_method: "upi" });
    const visitor = anonDb();
    expect((await visitor.rpc("submit_utr", { p_token: order.token, p_utr: utr() })).error).not.toBeNull();
    expect((await visitor.rpc("record_payment", { p_order_id: order.id, p_method: "cash" })).error).not.toBeNull();
    expect((await visitor.from("payments").select("id")).error).not.toBeNull();
    const kitchenDb = await signedInDb(kitchen);
    expect((await kitchenDb.rpc("record_payment", { p_order_id: order.id, p_method: "cash" })).error?.message).toBe(
      "not_allowed",
    );
    expect((await kitchenDb.from("payments").select("id")).data).toEqual([]);
  });

  it("lets only the owner change where the money goes", async () => {
    const managerDb = await signedInDb(manager);
    const change = (db: typeof ownerDb) =>
      db.from("settings").upsert({ key: "upi_vpa", value: "test@upi", is_public: false }, { onConflict: "key" });
    expect((await change(managerDb)).error?.message).toBe("not_allowed");
    expect((await change(ownerDb)).error).toBeNull();
  });
});

describe("split payments and refunds", () => {
  it("is paid once the parts add up, and refunds cannot exceed it", async () => {
    const order = await placed({}, 2, cashier.id);
    const pay = (method: "cash" | "upi", amount: number) =>
      cashierDb.rpc("record_payment", { p_order_id: order.id, p_method: method, p_amount: amount });

    expect((await pay("cash", 8000)).error).toBeNull();
    expect((await orderRow(order.id)).payment_status).toBe("unpaid");
    expect((await pay("upi", 20000)).error?.message).toBe("bad_amount");
    expect((await pay("upi", 0)).error?.message).toBe("bad_amount");
    expect((await pay("upi", 10000)).error).toBeNull();
    expect((await orderRow(order.id)).payment_status).toBe("paid");
    expect((await paymentsOf(order.id)).map((p) => [p.method, p.amount_paise])).toEqual([["cash", 8000], ["upi", 10000]]);
    expect((await pay("cash", 1)).error?.message).toBe("already_paid");

    const key = randomUUID();
    const refund = (amount: number, reason = "Test reason", request = randomUUID() as string) =>
      cashierDb.rpc("record_refund", {
        p_order_id: order.id, p_method: "cash", p_amount: amount, p_reference: "", p_reason: reason, p_key: request,
      });
    expect((await refund(5000, "Test reason", key)).error).toBeNull();
    // A double tap records it once.
    expect((await refund(5000, "Test reason", key)).error).toBeNull();
    expect((await refund(13001)).error?.message).toBe("bad_amount");
    expect((await refund(100, " ")).error?.message).toBe("reason_required");
    const saved = await serviceDb().from("refunds").select("amount_paise").eq("order_id", order.id);
    expect(saved.data).toEqual([{ amount_paise: 5000 }]);
  });
});

describe("bills", () => {
  it("numbers bills made at the same moment without gaps or repeats", async () => {
    const orders = [];
    for (let i = 0; i < 6; i++) orders.push(await placed({}, 1, cashier.id));
    const answers = await Promise.all(orders.map((o) => cashierDb.rpc("issue_invoice", { p_order_id: o.id })));
    expect(answers.map((a) => a.error)).toEqual(Array(6).fill(null));

    const bills = await Promise.all(orders.map((o) => invoiceOf(o.id)));
    const numbers = bills.map((bill) => bill!.seq).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => numbers[0] + i));
    expect(bills[0]!.number).toMatch(/^\d{4}-\d{2}\/\d{6}$/);
    expect(bills[0]!.data).toMatchObject({ total_paise: 9000, lines: [{ quantity: 1, line_paise: 9000 }] });

    // Asked again, it is the same bill.
    const again = await cashierDb.rpc("issue_invoice", { p_order_id: orders[0].id });
    expect(again.data).toBe(bills[0]!.id);
  });

  it("is made when the order is paid, cannot be changed, and is kept if the order stops", async () => {
    const order = await placed({ paid: true }, 1, cashier.id);
    const bill = (await invoiceOf(order.id))!;
    expect(await paymentsOf(order.id)).toEqual([{ method: "cash", amount_paise: 9000, utr: null }]);

    const db = serviceDb();
    expect((await db.from("invoices").update({ number: "1" }).eq("id", bill.id)).error?.message).toBe("invoice_is_fixed");
    expect((await db.from("invoices").update({ data: {} }).eq("id", bill.id)).error?.message).toBe("invoice_is_fixed");
    expect((await db.from("invoices").delete().eq("id", bill.id)).error?.message).toBe("invoice_is_fixed");

    await cashierDb.rpc("change_order_status", { p_order_id: order.id, p_to: "cancelled", p_reason: "Test stop" });
    expect(await invoiceOf(order.id)).toMatchObject({ number: bill.number, cancel_reason: "Test stop" });
    expect((await invoiceOf(order.id))!.cancelled_at).not.toBeNull();
  });
});

describe("day closing", () => {
  it("matches the day's payments and refunds", async () => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const before = (await serviceDb().from("cash_closings").select("*").eq("day", today).maybeSingle()).data;
    const totals = async () =>
      (await cashierDb.rpc("day_totals", { p_day: today })).data as Record<string, number>;
    const start = await totals();

    await placed({ paid: true }, 2, cashier.id);
    const online = await placed({ payment_method: "upi" }, 1);
    await cashierDb.rpc("mark_order_paid", { p_order_id: online.id });
    await cashierDb.rpc("record_refund", {
      p_order_id: online.id, p_method: "cash", p_amount: 1000, p_reference: "", p_reason: "Test", p_key: randomUUID(),
    });
    const end = await totals();
    expect(end.cash_paise - start.cash_paise).toBe(18000);
    expect(end.upi_paise - start.upi_paise).toBe(9000);
    expect(end.cash_refund_paise - start.cash_refund_paise).toBe(1000);

    expect((await cashierDb.rpc("close_day", { p_day: today, p_counted: 500, p_note: "Test" })).error).toBeNull();
    const closed = await serviceDb().from("cash_closings").select("*").eq("day", today).single();
    expect(closed.data).toMatchObject({
      expected_cash_paise: end.cash_paise - end.cash_refund_paise,
      upi_paise: end.upi_paise - end.upi_refund_paise,
      counted_cash_paise: 500,
    });

    await serviceDb().from("cash_closings").delete().eq("day", today);
    await serviceDb().from("activity_logs").delete().eq("entity_id", today);
    if (before) await serviceDb().from("cash_closings").insert(before);
  });
});

describe("delivery rules on the website", () => {
  const shop = { lat: 19.1439067, lng: 72.9928111 };
  /** A point this many metres due north of the restaurant. */
  const north = (metres: number) => ({ lat: shop.lat + metres / 111_195, lng: shop.lng });
  const area = { ...shop, radius_km: 3.5, charge_paise: 3000, min_paise: 15000, website: true, whatsapp: true, cash: false };
  const delivery = (extra: Record<string, unknown> = {}) => ({
    type: "delivery", address: "1 Test Lane, Test Town", ...north(1000), payment_method: "upi", ...extra,
  });
  const refusal = async (extra: Record<string, unknown>, qty = 2) => (await place(extra, qty)).error?.message;

  it("follows the owner's choices", async () => {
    await setSetting("delivery_paused", false);
    await setSetting("delivery", area);
    expect(await refusal(delivery(north(3600)))).toBe("outside_delivery_area");
    expect(await refusal(delivery(north(3400)))).toBeUndefined();
    expect(await refusal(delivery({ lat: null, lng: null }))).toBe("location_required");

    // A listed PIN code is enough for the area, and so is being near. Either way the
    // location comes too, for directions.
    await setSetting("delivery", { ...area, pincodes: ["400708"] });
    const noPlace = { lat: null, lng: null };
    expect(await refusal(delivery({ ...noPlace, pincode: "400708" }))).toBe("location_required");
    expect(await refusal(delivery({ ...north(9000), pincode: "400708" }))).toBeUndefined();
    expect(await refusal(delivery({ pincode: "400999" }))).toBeUndefined();
    expect(await refusal(delivery({ ...north(9000), pincode: "400999" }))).toBe("outside_delivery_area");
    // PIN codes alone work too, without the restaurant's place on the map.
    await setSetting("delivery", { pincodes: ["400708"], charge_paise: 3000, min_paise: 15000 });
    expect(await refusal(delivery({ pincode: "400708" }))).toBeUndefined();
    expect(await refusal(delivery())).toBe("outside_delivery_area");
    await setSetting("delivery", area);
    // The Stop delivery button.
    await setSetting("delivery_paused", true);
    expect(await refusal(delivery())).toBe("delivery_unavailable");
    await setSetting("delivery_paused", false);
    expect(await refusal(delivery(), 1)).toBe("delivery_minimum");
    expect(await refusal(delivery({ payment_method: "shop" }))).toBe("cash_unavailable");

    const chat = await placed(delivery({ whatsapp: true }));
    expect(chat.total_paise).toBe(21000);
    expect(await orderRow(chat.id)).toMatchObject({ status: "payment_pending", via_whatsapp: true });
    const kept = await serviceDb().from("deliveries").select("distance_m, pincode").eq("order_id", chat.id).single();
    expect(kept.data).toMatchObject({ pincode: null });
    expect(Math.abs(kept.data!.distance_m! - 1000)).toBeLessThan(5);

    await setSetting("delivery", { ...area, website: false, cash: true });
    expect(await refusal(delivery())).toBe("delivery_unavailable");
    const cash = await placed(delivery({ whatsapp: true, payment_method: "shop" }));
    expect((await orderRow(cash.id)).status).toBe("waiting");

    await setSetting("delivery", { ...area, whatsapp: false });
    expect(await refusal(delivery({ whatsapp: true }))).toBe("delivery_unavailable");
    // Without a UPI ID the website cannot take money, but staff on WhatsApp still can.
    await setSetting("upi_vpa", null);
    expect(await refusal(delivery())).toBe("upi_unavailable");
    await setSetting("delivery", area);
    expect((await place(delivery({ whatsapp: true }))).error).toBeNull();
    await setSetting("upi_vpa", "test@upi");

    await setSetting("delivery", null);
    expect(await refusal(delivery())).toBe("delivery_unavailable");
  });
});

describe("messages", () => {
  const messages = async (column: "order_id" | "reservation_id", id: string) =>
    (await serviceDb().from("notifications").select("*").eq(column, id).order("id")).data!;

  it("writes each one once, and a failed one leaves the order alone", async () => {
    const quiet = await placed();
    expect(await messages("order_id", quiet.id)).toEqual([]);

    await setSetting("alerts_enabled", true);
    await setSetting("alert_numbers", ["+919000000099"]);
    const order = await placed();
    await cashierDb.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" });
    await serviceDb().from("orders").update({ note: "again" }).eq("id", order.id);
    const written = await messages("order_id", order.id);
    expect(written.map((m) => [m.event, m.channel, m.recipient, m.status]).filter(([, channel]) => channel === "sms")).toEqual([
      ["order_new", "sms", "+919000000099", "queued"],
      ["order_accepted", "sms", "+919000000001", "queued"],
    ]);

    const claim = async () =>
      (await serviceDb().rpc("claim_notifications", { p_limit: 500 })).data!.filter((m) => m.order_id === order.id);
    expect((await claim()).length).toBe(written.length);
    expect(await claim()).toEqual([]);

    await serviceDb().from("notifications").update({ status: "failed", error: "Test failure" }).eq("order_id", order.id);
    const next = await cashierDb.rpc("change_order_status", { p_order_id: order.id, p_to: "preparing" });
    expect(next.error).toBeNull();
    await setSetting("alerts_enabled", false);
  });
});

describe("reports", () => {
  it("shows money by method and takes refunds off the profit", async () => {
    const window = { p_from: new Date(Date.now() - 3_600_000).toISOString(), p_to: new Date(Date.now() + 60_000).toISOString() };
    const read = async () =>
      (await ownerDb.rpc("report", window)).data as unknown as {
        money: { refunds_paise: number; cash_paise: number };
        profit: { profit_paise: number };
      };
    const order = await placed({ paid: true }, 2, cashier.id);
    const before = await read();
    await cashierDb.rpc("record_refund", {
      p_order_id: order.id, p_method: "cash", p_amount: 2000, p_reference: "", p_reason: "Test", p_key: randomUUID(),
    });
    const after = await read();
    expect(after.money.refunds_paise - before.money.refunds_paise).toBe(2000);
    expect(before.profit.profit_paise - after.profit.profit_paise).toBe(2000);
    expect(after.money.cash_paise).toBeGreaterThanOrEqual(18000);
  });
});
