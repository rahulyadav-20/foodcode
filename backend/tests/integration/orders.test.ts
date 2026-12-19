/**
 * The order rules as the database enforces them, whatever the website sends.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  anonDb,
  createTempDish,
  createTempStaff,
  createTempTable,
  keepSettings,
  removeDishes,
  removeOrders,
  removeStaff,
  removeTables,
  serviceDb,
  setSetting,
  signedInDb,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const PHONE = "+919000000000";

let owner: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let dish: { id: string; name: string };
let halfId: string;
let table: { id: string; name: string; code: string };
let restore: () => Promise<void>;

beforeAll(async () => {
  restore = await keepSettings(["opening_hours", "ordering_paused", "delivery"]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  [owner, cashier, kitchen] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
  ]);
  dish = await createTempDish(9000);
  const half = await serviceDb()
    .from("item_options")
    .insert({ item_id: dish.id, kind: "size", name: "Half", price_paise: 5000 })
    .select("id")
    .single();
  halfId = half.data!.id;
  table = await createTempTable();
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeTables([table?.id].filter(Boolean));
  await removeDishes([dish?.id].filter(Boolean));
  await restore?.();
  await removeStaff([cashier, kitchen, owner]);
});

const order = (extra: Record<string, unknown> = {}) => ({
  idempotency_key: randomUUID(),
  type: "takeaway",
  name: `${PREFIX} guest`,
  phone: PHONE,
  note: "",
  ...extra,
});

const lines = (extra: Record<string, unknown> = {}) => [
  { type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 2, ...extra },
];

async function place(o = order(), l: unknown[] = lines(), staff?: string) {
  return serviceDb().rpc("place_order", { p_order: o as never, p_lines: l as never, p_staff_id: staff });
}

async function placed(o = order(), l: unknown[] = lines(), staff?: string) {
  const { data, error } = await place(o, l, staff);
  if (error) throw new Error(error.message);
  const result = data as { id: string; order_no: number; token: string; total_paise: number; created: boolean };
  return result;
}

const read = async (id: string) =>
  (await serviceDb().from("orders").select("*, order_items(*)").eq("id", id).single()).data!;

describe("placing an order", () => {
  it("works out every price itself and copies the names in", async () => {
    const result = await placed(order({ total_paise: 1 }), [
      { ...lines()[0], unit_paise: 1, price: 1 },
      { ...lines()[0], sizeId: halfId, qty: 1 },
    ]);
    expect(result.total_paise).toBe(23000);

    const saved = await read(result.id);
    expect(saved).toMatchObject({ status: "waiting", payment_status: "unpaid", source: "web", subtotal_paise: 23000 });
    // 5% already inside the price.
    expect(saved.gst_paise).toBe(Math.round((23000 * 5) / 105));
    const items = saved.order_items.sort((a, b) => a.sort_order - b.sort_order);
    expect(items.map((i) => [i.name, i.options, i.unit_paise, i.line_paise])).toEqual([
      [dish.name, ["Full"], 9000, 18000],
      [dish.name, ["Half"], 5000, 5000],
    ]);

    await serviceDb().from("menu_items").update({ price_paise: 9900 }).eq("id", dish.id);
    expect((await read(result.id)).total_paise).toBe(23000);
    await serviceDb().from("menu_items").update({ price_paise: 9000 }).eq("id", dish.id);
  });

  it("makes one order from a double tap", async () => {
    const same = order();
    const [first, second] = await Promise.all([placed(same), placed(same)]);
    expect(second.id).toBe(first.id);
    expect([first.created, second.created].sort()).toEqual([false, true]);
    const { count } = await serviceDb()
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("idempotency_key", same.idempotency_key);
    expect(count).toBe(1);
  });

  it("refuses what cannot be served", async () => {
    const refusal = async (o = order(), l: unknown[] = lines()) => (await place(o, l)).error?.message;

    await serviceDb().from("menu_items").update({ is_sold_out: true }).eq("id", dish.id);
    expect(await refusal()).toBe("sold_out");
    await serviceDb().from("menu_items").update({ is_sold_out: false }).eq("id", dish.id);

    expect(await refusal(order(), lines({ id: randomUUID() }))).toBe("unavailable");
    expect(await refusal(order(), lines({ qty: 0 }))).toBe("bad_quantity");
    expect(await refusal(order(), [])).toBe("empty_order");
    expect(await refusal(order({ name: " " }))).toBe("contact_required");
    expect(await refusal(order({ type: "dine_in", table_code: "nope" }))).toBe("bad_table");
    expect(await refusal(order({ type: "delivery" }))).toBe("delivery_unavailable");
    expect(await refusal(order({ payment_method: "upi" }))).toBe("upi_unavailable");

    await setSetting("ordering_paused", true);
    expect(await refusal()).toBe("ordering_paused");
    await setSetting("ordering_paused", false);

    // A minute-long window twelve hours from now.
    const later = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })
      .format(new Date(Date.now() + 12 * 3600_000));
    const after = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })
      .format(new Date(Date.now() + 12 * 3600_000 + 60_000));
    // The Open and Close buttons decide, unless the owner also wants the hours to.
    await setSetting("opening_hours", { open: later, close: after });
    expect(await refusal()).toBeUndefined();
    await setSetting("opening_hours", { open: later, close: after, enforce: true });
    expect(await refusal()).toBe("closed");
    await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  });

  it("reads opening hours in Indian time, past midnight too", async () => {
    const open = async (hours: object, at: string) =>
      (await serviceDb().rpc("is_open", { p_hours: hours as never, p_at: at })).data;
    const lunch = { open: "12:00", close: "23:30" };
    // 06:30 UTC is 12:00 in India.
    expect(await open(lunch, "2026-01-01T06:30:00Z")).toBe(true);
    expect(await open(lunch, "2026-01-01T06:29:00Z")).toBe(false);
    const night = { open: "18:00", close: "02:00" };
    expect(await open(night, "2026-01-01T19:30:00Z")).toBe(true); // 01:00
    expect(await open(night, "2026-01-01T06:30:00Z")).toBe(false); // 12:00
  });
});

describe("moving an order", () => {
  it("allows only the steps in order, needs a reason and needs payment", async () => {
    const { id } = await placed();
    const cashierDb = await signedInDb(cashier);
    const kitchenDb = await signedInDb(kitchen);
    const move = async (db: typeof cashierDb, to: string, reason?: string) =>
      (await db.rpc("change_order_status", { p_order_id: id, p_to: to as never, p_reason: reason })).error?.message;

    expect(await move(cashierDb, "completed")).toBe("invalid_status_change");
    expect(await move(cashierDb, "preparing")).toBe("invalid_status_change");
    expect(await move(cashierDb, "rejected", "  ")).toBe("reason_required");
    expect(await move(kitchenDb, "accepted")).toBe("not_allowed");

    expect(await move(cashierDb, "accepted")).toBeUndefined();
    expect(await move(cashierDb, "accepted")).toBe("invalid_status_change");
    expect(await move(kitchenDb, "preparing")).toBeUndefined();
    expect(await move(kitchenDb, "ready")).toBeUndefined();
    expect(await move(kitchenDb, "completed")).toBe("not_allowed");
    expect(await move(cashierDb, "out_for_delivery")).toBe("invalid_status_change");
    expect(await move(cashierDb, "completed")).toBe("not_paid");

    expect((await kitchenDb.rpc("mark_order_paid", { p_order_id: id })).error?.message).toBe("not_allowed");
    expect((await cashierDb.rpc("mark_order_paid", { p_order_id: id })).error).toBeNull();
    expect((await cashierDb.rpc("mark_order_paid", { p_order_id: id })).error?.message).toBe("already_paid");
    expect(await move(cashierDb, "completed")).toBeUndefined();
    expect(await move(cashierDb, "cancelled", "Too late")).toBe("invalid_status_change");

    const history = await serviceDb()
      .from("order_status_history")
      .select("to_status, staff_id, created_at")
      .eq("order_id", id)
      .order("id");
    expect(history.data?.map((h) => [h.to_status, h.staff_id])).toEqual([
      ["waiting", null],
      ["accepted", cashier.id],
      ["preparing", kitchen.id],
      ["ready", kitchen.id],
      ["completed", cashier.id],
    ]);
  });

  it("cannot be done behind the rules' back", async () => {
    const { id } = await placed();
    const ownerDb = await signedInDb(owner);
    expect((await ownerDb.from("orders").update({ status: "completed" }).eq("id", id)).error?.code).toBe("42501");
    // Even the server's own key meets the same rules.
    const forced = await serviceDb().from("orders").update({ status: "completed" }).eq("id", id);
    expect(forced.error?.message).toBe("invalid_status_change");
    const cheaper = await serviceDb().from("orders").update({ total_paise: 1 }).eq("id", id);
    expect(cheaper.error?.message).toBe("order_is_fixed");
  });
});

describe("who sees orders", () => {
  it("keeps visitors out and the kitchen away from prices and contacts", async () => {
    const { id } = await placed(order({ type: "dine_in", table_code: table.code, note: "Less spicy" }));
    const visitor = anonDb();
    expect((await visitor.from("orders").select("id")).error?.code).toBe("42501");
    expect((await visitor.from("restaurant_tables").select("code")).error?.code).toBe("42501");
    const sneaky = await visitor.rpc("place_order", { p_order: order() as never, p_lines: lines() as never });
    expect(sneaky.error).not.toBeNull();

    const cashierDb = await signedInDb(cashier);
    expect((await cashierDb.rpc("place_order", { p_order: order() as never, p_lines: lines() as never })).error).not.toBeNull();
    await cashierDb.rpc("change_order_status", { p_order_id: id, p_to: "accepted" });

    const kitchenDb = await signedInDb(kitchen);
    expect((await kitchenDb.from("orders").select("id")).data).toEqual([]);
    expect((await kitchenDb.from("order_items").select("id")).data).toEqual([]);
    const board = await kitchenDb.rpc("kitchen_orders");
    const mine = (board.data as { id: string }[]).find((o) => o.id === id)!;
    expect(mine).toMatchObject({ table: table.name, note: "Less spicy", status: "accepted" });
    expect(JSON.stringify(mine)).not.toMatch(/paise|phone|9000000000|guest/i);
    expect((await cashierDb.rpc("kitchen_orders")).error?.message).toBe("not_allowed");
  });
});

describe("counter and delivery orders", () => {
  it("sends a counter order to the kitchen and logs its discount", async () => {
    const result = await placed(order({ discount_paise: 1000, paid: true, phone: null }), lines(), cashier.id);
    expect(result.total_paise).toBe(17000);
    expect(await read(result.id)).toMatchObject({ source: "pos", status: "accepted", payment_status: "paid", paid_by: cashier.id });
    const log = await serviceDb().from("activity_logs").select("action, actor_id").eq("entity_id", result.id);
    expect(log.data).toEqual(
      expect.arrayContaining([
        { action: "discount_given", actor_id: cashier.id },
        { action: "payment_received", actor_id: cashier.id },
      ]),
    );
    expect((await place(order({ discount_paise: 999_999 }), lines(), cashier.id)).error?.message).toBe("bad_discount");
    expect((await place(order(), lines(), kitchen.id)).error?.message).toBe("not_allowed");
  });

  it("takes a delivery from staff, waits for payment and takes a rider", async () => {
    await setSetting("delivery", { lat: 19.1439, lng: 72.9928, radius_km: 3.5, charge_paise: 3000 });
    const delivery = { type: "delivery", address: "1 Test Lane, Test Town" };
    const result = await placed(order(delivery), lines(), cashier.id);
    expect(result.total_paise).toBe(21000);
    expect((await read(result.id)).status).toBe("payment_pending");

    const cashierDb = await signedInDb(cashier);
    const accept = await cashierDb.rpc("change_order_status", { p_order_id: result.id, p_to: "accepted" });
    expect(accept.error?.message).toBe("not_paid");
    // Staff check the money, then record it; only now may it reach the kitchen.
    expect((await cashierDb.rpc("mark_order_paid", { p_order_id: result.id })).error).toBeNull();
    expect((await cashierDb.rpc("change_order_status", { p_order_id: result.id, p_to: "accepted" })).error).toBeNull();

    const rider = await cashierDb.rpc("assign_rider", { p_order_id: result.id, p_name: "Test rider", p_phone: PHONE });
    expect(rider.error).toBeNull();
    const saved = await serviceDb().from("deliveries").select("rider_name").eq("order_id", result.id).single();
    expect(saved.data?.rider_name).toBe("Test rider");
  });
});
