/**
 * Stock, recipes and expenses as the database enforces them.
 */
import { randomUUID } from "node:crypto";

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
  tempPhone,
  removeCustomers,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const PHONE = tempPhone();

let owner: TempStaff;
let cashier: TempStaff;
let keeper: TempStaff;
let dish: { id: string; name: string };
let halfId: string;
let restore: () => Promise<void>;
const ingredients: string[] = [];
const feasts: string[] = [];

beforeAll(async () => {
  restore = await keepSettings(["auto_sold_out"]);
  [owner, cashier, keeper] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("cashier"),
    createTempStaff("store_keeper"),
  ]);
  dish = await createTempDish(10000);
  const half = await serviceDb()
    .from("item_options")
    .insert({ item_id: dish.id, kind: "size", name: "Half", price_paise: 6000 })
    .select("id")
    .single();
  halfId = half.data!.id;
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await serviceDb().from("feasts").delete().in("id", feasts);
  await removeIngredients(ingredients);
  await removeDishes([dish?.id].filter(Boolean));
  await removeCustomers([PHONE]);
  await restore?.();
  await removeStaff([owner, cashier, keeper]);
});

/** An ingredient used 200 g in a full plate and 100 g in a half. */
async function stocked(grams: number, rupeesPerKg = 200) {
  const ingredient = await createTempIngredient();
  ingredients.push(ingredient.id);
  const db = await signedInDb(keeper);
  if (grams) {
    const bought = await db.rpc("record_purchase", {
      p_purchase: {
        idempotency_key: randomUUID(),
        bought_on: "2026-01-01",
        lines: [{ ingredient_id: ingredient.id, quantity: grams, cost_paise: (grams * rupeesPerKg) / 10 }],
      },
    });
    expect(bought.error).toBeNull();
  }
  const saved = await db.rpc("save_recipe", {
    p_item_id: dish.id,
    p_lines: [
      { ingredient_id: ingredient.id, option_id: null, quantity: 200 },
      { ingredient_id: ingredient.id, option_id: halfId, quantity: 100 },
    ],
  });
  expect(saved.error).toBeNull();
  return ingredient.id;
}

const line = (qty: number, sizeId: string | null = null) => ({ type: "dish", id: dish.id, sizeId, addonIds: [], qty });

/** A website order, so it waits to be accepted. */
async function waiting(lines: unknown[]) {
  const restoreHours = await keepSettings(["opening_hours", "ordering_paused"]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  await setSetting("ordering_paused", false);
  const { data, error } = await serviceDb().rpc("place_order", {
    p_order: { idempotency_key: randomUUID(), type: "takeaway", name: `${PREFIX} guest`, phone: PHONE },
    p_lines: lines as never,
  });
  await restoreHours();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

const movements = async (ingredient: string) =>
  (await serviceDb().from("stock_movements").select("kind, quantity, order_id").eq("ingredient_id", ingredient).order("id")).data!;

const stock = async (ingredient: string) =>
  Number((await serviceDb().from("ingredient_stock").select("stock").eq("id", ingredient).single()).data!.stock);

describe("an accepted order", () => {
  it("takes the right ingredients exactly once", async () => {
    const rice = await stocked(2000);
    const id = await waiting([line(2), line(1, halfId)]);
    expect(await stock(rice)).toBe(2000);

    const db = await signedInDb(cashier);
    for (const to of ["accepted", "preparing", "ready"] as const) {
      expect((await db.rpc("change_order_status", { p_order_id: id, p_to: to })).error).toBeNull();
    }
    // Two full plates and one half, taken once.
    const taken = (await movements(rice)).filter((m) => m.kind === "order");
    expect(taken.map((m) => Number(m.quantity))).toEqual([-500]);
    expect(await stock(rice)).toBe(1500);
  });

  it("keeps stock equal to the total of its movements", async () => {
    const rice = await stocked(1000);
    const db = await signedInDb(keeper);
    await db.rpc("record_wastage", { p_ingredient_id: rice, p_quantity: 50, p_note: "Spilt", p_key: randomUUID() });
    await db.rpc("record_count", { p_lines: [{ ingredient_id: rice, counted: 900 }], p_note: "", p_key: randomUUID() });
    const id = await waiting([line(1)]);
    await (await signedInDb(cashier)).rpc("change_order_status", { p_order_id: id, p_to: "accepted" });

    const rows = await movements(rice);
    expect(rows.map((m) => m.kind)).toEqual(["purchase", "wastage", "count", "order"]);
    const total = rows.reduce((sum, m) => sum + Number(m.quantity), 0);
    expect(total).toBe(700);
    expect(await stock(rice)).toBe(total);
  });

  it("asks what happens to the ingredients when it is cancelled", async () => {
    const rice = await stocked(1000);
    const db = await signedInDb(cashier);
    const make = async () => {
      const id = await waiting([line(1)]);
      await db.rpc("change_order_status", { p_order_id: id, p_to: "accepted" });
      return id;
    };

    const first = await make();
    const plain = await db.rpc("change_order_status", { p_order_id: first, p_to: "cancelled", p_reason: "Left" });
    expect(plain.error?.message).toBe("stock_choice_required");

    expect((await db.rpc("cancel_order", { p_order_id: first, p_reason: "Left", p_waste: false })).error).toBeNull();
    expect(await stock(rice)).toBe(1000);

    const second = await make();
    expect((await db.rpc("cancel_order", { p_order_id: second, p_reason: "Burnt", p_waste: true })).error).toBeNull();
    expect(await stock(rice)).toBe(800);
    const wasted = (await movements(rice)).filter((m) => m.kind === "wastage");
    expect(wasted.map((m) => Number(m.quantity))).toEqual([-200]);
  });

  it("counts the dishes inside a feast", async () => {
    const rice = await stocked(1000);
    const made = await serviceDb().rpc("save_feast", {
      p_feast: {
        slug: `test-feast-${randomUUID().slice(0, 8)}`,
        name: `Test feast ${randomUUID().slice(0, 8)}`,
        serves: "",
        includes: [],
        price_paise: 30000,
        is_sold_out: false,
        is_active: true,
        sort_order: 9999,
      },
      p_items: [{ item_id: dish.id, quantity: 2 }],
    });
    feasts.push(made.data!);
    const id = await waiting([{ type: "feast", id: made.data, qty: 2 }]);
    await (await signedInDb(cashier)).rpc("change_order_status", { p_order_id: id, p_to: "accepted" });
    expect(await stock(rice)).toBe(200);
  });
});

describe("the automatic sold-out setting", () => {
  const dishNow = async () =>
    (await serviceDb().from("menu_items").select("is_sold_out, sold_out_by_stock").eq("id", dish.id).single()).data!;

  it("marks a dish sold out when stock runs out, and back when it returns", async () => {
    await setSetting("auto_sold_out", true);
    const rice = await stocked(150);
    // Enough for a half plate, so it stays on sale.
    expect((await dishNow()).is_sold_out).toBe(false);

    const db = await signedInDb(keeper);
    await db.rpc("record_wastage", { p_ingredient_id: rice, p_quantity: 100, p_note: "Spilt", p_key: randomUUID() });
    expect(await dishNow()).toEqual({ is_sold_out: true, sold_out_by_stock: true });

    await db.rpc("record_count", { p_lines: [{ ingredient_id: rice, counted: 5000 }], p_note: "", p_key: randomUUID() });
    expect(await dishNow()).toEqual({ is_sold_out: false, sold_out_by_stock: false });
  });

  it("never brings back a dish a person marked sold out", async () => {
    const rice = await stocked(5000);
    await (await signedInDb(owner)).from("menu_items").update({ is_sold_out: true }).eq("id", dish.id);
    await (await signedInDb(keeper)).rpc("record_wastage", {
      p_ingredient_id: rice,
      p_quantity: 1,
      p_note: "Spilt",
      p_key: randomUUID(),
    });
    expect((await dishNow()).is_sold_out).toBe(true);
    await serviceDb().from("menu_items").update({ is_sold_out: false }).eq("id", dish.id);
  });
});

describe("who may do what", () => {
  it("makes one purchase from a double tap, and refuses the cashier", async () => {
    const oil = await createTempIngredient("litre");
    ingredients.push(oil.id);
    const purchase = {
      idempotency_key: randomUUID(),
      bought_on: "2026-01-01",
      lines: [{ ingredient_id: oil.id, quantity: 1000, cost_paise: 15000 }],
    };
    const refused = await (await signedInDb(cashier)).rpc("record_purchase", { p_purchase: purchase });
    expect(refused.error?.code).toBe("42501");

    const db = await signedInDb(keeper);
    const [first, second] = await Promise.all([
      db.rpc("record_purchase", { p_purchase: purchase }),
      db.rpc("record_purchase", { p_purchase: purchase }),
    ]);
    expect(first.data).toBe(second.data);
    expect(await stock(oil.id)).toBe(1000);
    // Stock is only changed by the recording functions.
    const forged = await db.from("stock_movements").insert({ ingredient_id: oil.id, quantity: 9999, kind: "count" });
    expect(forged.error?.code).toBe("42501");
  });

  it("shows the store keeper no orders or expenses", async () => {
    const db = await signedInDb(keeper);
    expect((await db.from("orders").select("id")).data).toEqual([]);
    expect((await db.from("expenses").select("id")).data).toEqual([]);
    expect((await (await signedInDb(cashier)).from("ingredients").select("id")).data).toEqual([]);
    const added = await db
      .from("expenses")
      .insert({ idempotency_key: randomUUID(), spent_on: "2026-01-01", category: "Other", amount_paise: 100 });
    expect(added.error?.code).toBe("42501");
  });
});
