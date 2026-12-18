/**
 * Shared by the database and browser tests. Everything they create is named
 * "Test ..." and removed afterwards. They refuse to touch a hosted database.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import type { Role } from "../src/lib/auth/roles";
import type { Database } from "../src/lib/supabase/database.types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error("Tests only run against a local Supabase. Run: npm run db:start && npm run setup");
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
