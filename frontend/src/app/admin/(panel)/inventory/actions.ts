"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { parseQuantity, stockError, UNITS } from "@/lib/inventory";
import { idSchema, ingredientSchema, purchaseSchema, supplierSchema, wastageSchema } from "@/lib/validation";

const refresh = () => revalidatePath("/admin", "layout");

function refused(error: { code?: string; message: string }): ActionState {
  if (error.code !== "P0001" && error.code !== "42501") console.error("Stock could not be saved:", error.message);
  return fail(stockError(error.code === "42501" ? "not_allowed" : error.message));
}

export async function saveIngredient(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return denied();
  const parsed = ingredientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { name, unit, lowStock, isActive } = parsed.data;
  const low = Math.round(lowStock * UNITS[unit].factor * 1000) / 1000;

  const id = formData.get("id");
  if (id) {
    // How it is measured never changes: the stock is already counted that way.
    const { error } = await ctx.supabase
      .from("ingredients")
      .update({ name, low_stock: low, is_active: isActive })
      .eq("id", idSchema.parse(id));
    if (error) return dbError(error, "ingredient");
  } else {
    const { error } = await ctx.supabase.from("ingredients").insert({ name, unit, low_stock: low });
    if (error) return dbError(error, "ingredient");
  }
  refresh();
  return ok("Saved.");
}

export async function saveSupplier(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return denied();
  const parsed = supplierSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase.from("suppliers").insert(parsed.data);
  if (error) return dbError(error, "supplier");
  refresh();
  return ok("Supplier added.");
}

export type PurchaseResult = { ok: true } | { ok: false; message: string };

/** Quantities are typed in kg, litres or pieces, and costs in rupees. */
export async function recordPurchase(input: unknown): Promise<PurchaseResult> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return { ok: false, message: stockError("not_allowed") };
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." };
  const purchase = parsed.data;

  const ids = purchase.lines.map((line) => line.ingredientId);
  const found = await ctx.supabase.from("ingredients").select("id, unit").in("id", ids);
  const factor = new Map(found.data?.map((row) => [row.id, UNITS[row.unit].factor]));
  if (ids.some((id) => !factor.has(id))) return { ok: false, message: "Choose each ingredient again." };

  const { error } = await ctx.supabase.rpc("record_purchase", {
    p_purchase: {
      idempotency_key: purchase.key,
      supplier_id: purchase.supplierId,
      bought_on: purchase.boughtOn,
      note: purchase.note,
      lines: purchase.lines.map((line) => ({
        ingredient_id: line.ingredientId,
        quantity: Math.round(line.quantity * factor.get(line.ingredientId)! * 1000) / 1000,
        cost_paise: line.cost,
      })),
    },
  });
  if (error) return { ok: false, message: refused(error).message! };
  refresh();
  return { ok: true };
}

export async function recordWastage(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return denied();
  const parsed = wastageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { key, ingredientId, quantity, reason } = parsed.data;

  const found = await ctx.supabase.from("ingredients").select("unit").eq("id", ingredientId).maybeSingle();
  if (!found.data) return fail("Choose the ingredient again.");

  // Wastage is typed in the small unit: grams, millilitres or pieces.
  const { error } = await ctx.supabase.rpc("record_wastage", {
    p_ingredient_id: ingredientId,
    p_quantity: quantity,
    p_note: reason,
    p_key: key,
  });
  if (error) return refused(error);
  refresh();
  return ok("Wastage recorded.");
}

export async function recordCount(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return denied();
  const key = idSchema.safeParse(formData.get("key"));
  if (!key.success) return invalid(key.error);
  const found = await ctx.supabase.from("ingredients").select("id, name, unit");
  if (found.error) return fail("The ingredients could not be read.");

  // Only the boxes that were filled in are counted.
  const lines: { ingredient_id: string; counted: number }[] = [];
  for (const ingredient of found.data) {
    const typed = String(formData.get(`counted_${ingredient.id}`) ?? "").trim();
    if (!typed) continue;
    const counted = parseQuantity(typed, UNITS[ingredient.unit].factor);
    if (counted === null) return fail(`Check the number for ${ingredient.name}.`);
    lines.push({ ingredient_id: ingredient.id, counted });
  }
  if (!lines.length) return fail("Enter what you counted for at least one ingredient.");

  const { error } = await ctx.supabase.rpc("record_count", {
    p_lines: lines,
    p_note: String(formData.get("note") ?? "").slice(0, 200),
    p_key: key.data,
  });
  if (error) return refused(error);
  refresh();
  return ok(`Stock updated for ${lines.length} ${lines.length === 1 ? "ingredient" : "ingredients"}.`);
}

/** Boxes are named q:<ingredient>:<size or add-on id, or "full">, in g, ml or pieces. */
export async function saveRecipe(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageInventory");
  if (!ctx) return denied();
  const itemId = idSchema.safeParse(formData.get("itemId"));
  if (!itemId.success) return invalid(itemId.error);
  const options = await ctx.supabase.from("item_options").select("id, name, kind").eq("item_id", itemId.data);
  if (options.error) return fail("The dish could not be read.");

  const full = new Map<string, number>();
  const extra = new Map<string, number>();
  for (const [name, raw] of formData.entries()) {
    const match = /^q:([0-9a-f-]{36}):([0-9a-f-]{36}|full)$/.exec(name);
    const typed = String(raw).trim();
    if (!match || !typed) continue;
    const value = parseQuantity(typed);
    if (value === null) return fail("Use plain numbers, such as 150 or 2.5.");
    if (value === 0) continue;
    if (match[2] === "full") full.set(match[1], value);
    else extra.set(`${match[1]}:${match[2]}`, value);
  }

  // A Half left empty uses half of the full plate.
  const half = options.data.find((option) => option.kind === "size" && option.name.toLowerCase() === "half");
  if (half) {
    for (const [ingredient, value] of full) {
      const key = `${ingredient}:${half.id}`;
      if (!extra.has(key)) extra.set(key, Math.max(0.001, Math.round(value * 500) / 1000));
    }
  }
  const lines = [
    ...[...full].map(([ingredient_id, quantity]) => ({ ingredient_id, option_id: null as string | null, quantity })),
    ...[...extra].map(([key, quantity]) => {
      const [ingredient_id, option_id] = key.split(":");
      return { ingredient_id, option_id: option_id as string | null, quantity };
    }),
  ];

  const { error } = await ctx.supabase.rpc("save_recipe", { p_item_id: itemId.data, p_lines: lines });
  if (error) return refused(error);
  refresh();
  return ok("Recipe saved.");
}

export async function setAutoSoldOut(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageWebsite");
  if (!ctx) return denied();
  const on = formData.get("on") === "true";
  const { error } = await ctx.supabase
    .from("settings")
    .upsert({ key: "auto_sold_out", value: on, is_public: false }, { onConflict: "key" });
  if (error) return dbError(error, "setting");
  // The menu may change with it.
  revalidatePath("/", "layout");
  return ok(on ? "Dishes now sell out by themselves." : "Turned off.");
}
