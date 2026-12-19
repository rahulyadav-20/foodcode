/**
 * The restaurant's own discount, as the database applies it.
 * Run these on a throwaway database.
 */
import { randomInt, randomUUID } from "node:crypto";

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
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const CODE = `T${randomUUID().slice(0, 8).toUpperCase()}`;

let cashier: TempStaff;
let dish: { id: string };
let restore: () => Promise<void>;

beforeAll(async () => {
  restore = await keepSettings(["discount", "gst"]);
  await setSetting("gst", { rate_percent: 5, prices_include_gst: false });
  cashier = await createTempStaff("cashier");
  dish = await createTempDish(12500);
  // ₹30 off, one use in all.
  const coupon = await serviceDb().from("coupons").insert({ code: CODE, kind: "amount", value: 3000, max_uses: 1, once_per_phone: false });
  if (coupon.error) throw coupon.error;
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeDishes([dish.id]);
  await removeStaff([cashier]);
  await serviceDb().from("coupons").delete().eq("code", CODE);
  await restore();
});

/** A discount that is on, with only what the test cares about changed. */
const set = (values: Partial<{ enabled: boolean; percent: number; max_paise: number; min_paise: number }>) =>
  setSetting("discount", { enabled: true, percent: 10, max_paise: 0, min_paise: 0, ...values });

async function place(qty: number, extra: Record<string, unknown> = {}, staff?: string) {
  const { data, error } = await serviceDb().rpc("place_order", {
    p_order: {
      idempotency_key: randomUUID(),
      type: "takeaway",
      name: `${PREFIX} guest`,
      phone: `+9198${randomInt(10_000_000, 99_999_999)}`,
      ...extra,
    } as never,
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty }] as never,
    p_staff_id: staff,
  });
  if (error) throw new Error(error.message);
  const id = (data as unknown as { id: string }).id;
  const order = await serviceDb()
    .from("orders")
    .select("subtotal_paise, discount_paise, gst_paise, total_paise, coupon_code, coupon_paise")
    .eq("id", id)
    .single();
  const logs = await serviceDb().from("activity_logs").select("details").eq("entity_id", id).eq("action", "discount_given");
  return { ...order.data!, logged: logs.data!.map((row) => (row.details as { discount_paise: number }).discount_paise) };
}

describe("the discount", () => {
  it("does nothing while it is switched off", async () => {
    await set({ enabled: false, percent: 15 });
    expect(await place(1)).toMatchObject({ discount_paise: 0, total_paise: 13125 });
  });

  it("comes off website and counter orders before GST, and is not logged as a staff discount", async () => {
    await set({ percent: 15 });
    // 15% of ₹125 is ₹18.75; GST is on the ₹106.25 left.
    const web = await place(1);
    expect(web).toMatchObject({ subtotal_paise: 12500, discount_paise: 1875, gst_paise: 531, total_paise: 11156, logged: [] });
    expect((await place(1, {}, cashier.id)).total_paise).toBe(11156);
  });

  it("never takes off more than its limit", async () => {
    await set({ percent: 20, max_paise: 2000 });
    // 20% of ₹125 is ₹25, and of ₹250 is ₹50.
    expect((await place(1)).discount_paise).toBe(2000);
    expect((await place(2)).discount_paise).toBe(2000);
    await set({ percent: 10, max_paise: 2000 });
    expect((await place(1)).discount_paise).toBe(1250);
  });

  it("adds to a discount the cashier gives, which alone is logged", async () => {
    await set({});
    expect(await place(1, { discount_paise: 1000 }, cashier.id)).toMatchObject({ discount_paise: 2250, logged: [1000] });
    // Together they cannot be more than the food.
    await expect(place(1, { discount_paise: 11500 }, cashier.id)).rejects.toThrow("bad_discount");
  });

  it("starts at the smallest bill set for it", async () => {
    await set({ min_paise: 20000 });
    expect((await place(1)).discount_paise).toBe(0);
    expect((await place(2)).discount_paise).toBe(2500);
  });

  it("is not taken from a Swiggy or Zomato order", async () => {
    await set({});
    const order = await place(
      1,
      { app: "swiggy", app_ref: `${PREFIX}-1`, app_total_paise: 12500, phone: undefined },
      cashier.id,
    );
    expect(order).toMatchObject({ discount_paise: 0, total_paise: 12500 });
  });

  it("is not added to a coupon: the bigger one is used, and a losing code is not used up", async () => {
    // 30% of ₹125 is ₹37.50, which beats the ₹30 code.
    await set({ percent: 30 });
    expect(await place(1, { coupon: CODE })).toMatchObject({ discount_paise: 3750, coupon_code: null, coupon_paise: 0, logged: [] });
    // 10% is ₹12.50, so the code wins. Its one use was not spent above.
    await set({});
    expect(await place(1, { coupon: CODE })).toMatchObject({ discount_paise: 3000, coupon_code: CODE, coupon_paise: 3000, logged: [3000] });
    await expect(place(1, { coupon: CODE })).rejects.toThrow("bad_coupon");
  });
});
