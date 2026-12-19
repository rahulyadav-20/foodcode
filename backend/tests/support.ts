/**
 * Shared by the database and browser tests. Everything they create is named
 * "Test ..." and removed afterwards. They refuse to touch a hosted database.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "../types/database.types";

type Role = Database["public"]["Enums"]["staff_role"];

// Read from the folder the tests were started in: frontend or backend.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error("Tests only run against a local Supabase. Run: npm run db:start, then npm run setup");
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export const serviceDb = () => createClient<Database>(url, serviceKey, noSession);
export const anonDb = () => createClient<Database>(url, publishableKey, noSession);

export type TempStaff = { id: string; email: string; password: string; name: string };

export async function createTempStaff(role: Role): Promise<TempStaff> {
  const db = serviceDb();
  const tag = randomUUID().slice(0, 8);
  const email = `test-${role}-${tag}@foodcode.test`;
  const password = randomBytes(18).toString("base64url");
  const name = `Test ${role} ${tag}`;

  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const row = await db.from("staff").insert({ id: data.user.id, email, full_name: name, role });
  if (row.error) throw row.error;

  return { id: data.user.id, email, password, name };
}

export async function removeStaff(members: (TempStaff | undefined)[]) {
  const db = serviceDb();
  for (const member of members) {
    if (!member) continue;
    await db.from("activity_logs").delete().eq("actor_id", member.id);
    await db.from("activity_logs").delete().eq("entity_id", member.id);
    await db.auth.admin.deleteUser(member.id);
  }
}

export async function signedInDb(member: TempStaff) {
  const db = anonDb();
  const { error } = await db.auth.signInWithPassword({
    email: member.email,
    password: member.password,
  });
  if (error) throw error;
  return db;
}

export async function createTempDish(pricePaise = 32000) {
  const db = serviceDb();
  const tag = randomUUID().slice(0, 8);
  const category = await db.from("categories").select("id").order("sort_order").limit(1).single();
  if (category.error) throw new Error("No categories. Run: npm run seed");
  const { data, error } = await db
    .from("menu_items")
    .insert({
      category_id: category.data.id,
      slug: `test-dish-${tag}`,
      name: `Test dish ${tag}`,
      price_paise: pricePaise,
      diet: "veg",
      sort_order: 9999,
    })
    .select("id, name, slug")
    .single();
  if (error) throw error;
  return data;
}

export async function removeDishes(ids: string[]) {
  const db = serviceDb();
  for (const id of ids) {
    await db.from("menu_items").delete().eq("id", id);
    await db.from("activity_logs").delete().eq("entity_id", id);
  }
}

export async function dishPrice(id: string) {
  const { data, error } = await serviceDb()
    .from("menu_items")
    .select("price_paise")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data.price_paise;
}

export async function createTempFeast(dishId: string) {
  const tag = randomUUID().slice(0, 8);
  const { data: id, error } = await serviceDb().rpc("save_feast", {
    p_feast: {
      slug: `test-feast-${tag}`,
      name: `Test feast ${tag}`,
      serves: "Serves 2",
      includes: ["Two plates"],
      price_paise: 50000,
      is_sold_out: false,
      is_active: true,
      sort_order: 9999,
    },
    p_items: [{ item_id: dishId, quantity: 2 }],
  });
  if (error) throw error;
  return { id, name: `Test feast ${tag}` };
}

export async function removeFeasts(ids: string[]) {
  const db = serviceDb();
  for (const id of ids) {
    await db.from("feasts").delete().eq("id", id);
    await db.from("activity_logs").delete().eq("entity_id", id);
  }
}

/** Remembers these settings and returns a function that puts them back exactly. */
export async function keepSettings(keys: string[]) {
  const db = serviceDb();
  // A minute early, in case the database's clock is a little behind.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data, error } = await db.from("settings").select("*").in("key", keys);
  if (error) throw error;
  return async () => {
    // Deleting and inserting restores every column, including who last saved.
    await db.from("settings").delete().in("key", keys);
    await db.from("settings").insert(data);
    // And the log lines made by the tests' own changes, which have no staff name.
    await db
      .from("activity_logs")
      .delete()
      .is("actor_id", null)
      .eq("action", "setting_changed")
      .in("entity_id", keys)
      .gte("created_at", since);
  };
}

export async function setSetting(key: string, value: unknown) {
  const { error } = await serviceDb()
    .from("settings")
    .update({ value: value as never })
    .eq("key", key);
  if (error) throw error;
}

export async function createTempTable() {
  const tag = randomUUID().slice(0, 8);
  const { data, error } = await serviceDb()
    .from("restaurant_tables")
    .insert({ name: `Test table ${tag}`, seats: 4 })
    .select("id, name, code")
    .single();
  if (error) throw error;
  return data;
}

/** Orders placed with this name prefix are test orders and are removed. */
export async function removeOrders(namePrefix: string) {
  const db = serviceDb();
  const { data } = await db.from("orders").delete().like("customer_name", `${namePrefix}%`).select("id");
  for (const order of data ?? []) await db.from("activity_logs").delete().eq("entity_id", order.id);
}

export async function removeTables(ids: string[]) {
  const db = serviceDb();
  for (const id of ids) {
    await db.from("orders").delete().eq("table_id", id);
    await db.from("table_sessions").delete().eq("table_id", id);
    const { data } = await db.from("reservations").delete().eq("table_id", id).select("id");
    for (const booking of data ?? []) await db.from("activity_logs").delete().eq("entity_id", booking.id);
    await db.from("restaurant_tables").delete().eq("id", id);
  }
}

/** A website order for one real dish, made the way the server makes it. */
export async function createWebOrder(customerName: string, phone = "+919876543210") {
  const db = serviceDb();
  const dish = await db.from("menu_items").select("id").eq("slug", "chicken-lollipop").single();
  if (dish.error) throw new Error("The menu is not seeded. Run: npm run seed");
  const { data, error } = await db.rpc("place_order", {
    p_order: {
      idempotency_key: randomUUID(),
      type: "takeaway",
      name: customerName,
      phone,
    },
    p_lines: [{ type: "dish", id: dish.data.id, sizeId: null, addonIds: [], qty: 1 }],
  });
  if (error) throw error;
  return data as { id: string; order_no: number; token: string; total_paise: number };
}

/**
 * A booking for a table made by the test, at 7 pm India time two days ahead,
 * so it does not matter what time of day the tests run.
 */
export async function createTempBooking(tableId: string, customerName: string) {
  const day = new Date(Date.now() + 48 * 3_600_000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  const { data, error } = await serviceDb().rpc("place_reservation", {
    p_booking: {
      idempotency_key: randomUUID(),
      table_id: tableId,
      starts_at: `${day}T19:00:00+05:30`,
      guests: 2,
      name: customerName,
      phone: "+919876543210",
    },
  });
  if (error) throw error;
  return data as { id: string; booking_no: number; token: string };
}

/** Removes test ingredients with everything recorded against them. */
export async function removeIngredients(ids: string[]) {
  const db = serviceDb();
  if (!ids.length) return;
  const bought = await db.from("purchase_items").select("purchase_id").in("ingredient_id", ids);
  await db.from("stock_movements").delete().in("ingredient_id", ids);
  await db.from("stock_counts").delete().in("ingredient_id", ids);
  await db.from("recipes").delete().in("ingredient_id", ids);
  await db.from("purchase_items").delete().in("ingredient_id", ids);
  await db.from("purchases").delete().in("id", (bought.data ?? []).map((row) => row.purchase_id));
  await db.from("ingredients").delete().in("id", ids);
}

export async function createTempIngredient(unit: "kg" | "litre" | "piece" = "kg") {
  const { data, error } = await serviceDb()
    .from("ingredients")
    .insert({ name: `Test ingredient ${randomUUID().slice(0, 8)}`, unit })
    .select("id, name")
    .single();
  if (error) throw error;
  return data;
}

/** A mobile number nobody else in the tests is using. */
export const tempPhone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

export async function removeCustomers(phones: string[]) {
  const db = serviceDb();
  if (!phones.length) return;
  await db.from("customers").delete().in("phone", phones);
  await db.from("phone_codes").delete().in("phone", phones);
}

export async function removeCoupons(codes: string[]) {
  const db = serviceDb();
  const { data } = await db.from("coupons").delete().in("code", codes).select("id");
  for (const coupon of data ?? []) await db.from("activity_logs").delete().eq("entity_id", coupon.id);
}
