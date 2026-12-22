"use server";

import { revalidatePath } from "next/cache";

import { authorize } from "@/lib/auth/session";
import { hashKey, KEY_SETTING, newKey } from "@/lib/print/agent-key";

export type KeyResult = { ok: true; key: string } | { ok: false; message: string };

/** Makes the key for the network printer helper. It is shown once, only its hash is kept. A new key ends the old one. */
export async function makePrinterKey(): Promise<KeyResult> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  const key = newKey();
  const { error } = await ctx.supabase.from("settings").upsert({ key: KEY_SETTING, value: hashKey(key), is_public: false }, { onConflict: "key" });
  if (error) return { ok: false, message: "The key could not be saved." };
  revalidatePath("/admin/printer");
  return { ok: true, key };
}

export async function removePrinterKey(): Promise<{ ok: boolean; message?: string }> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  const { error } = await ctx.supabase.from("settings").upsert({ key: KEY_SETTING, value: null, is_public: false }, { onConflict: "key" });
  if (error) return { ok: false, message: "The key could not be removed." };
  revalidatePath("/admin/printer");
  return { ok: true };
}
