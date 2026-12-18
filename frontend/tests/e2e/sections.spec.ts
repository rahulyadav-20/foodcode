/**
 * Feasts, drinks and the gallery show only when there is something to put in
 * them. This adds one of each for a moment. It runs after the other tests,
 * because a new menu section would change what they count.
 */
import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempFeast,
  removeDishes,
  removeFeasts,
  serviceDb,
} from "../../../backend/tests/support";
import { watchForErrors } from "./helpers";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("feasts, drinks and photos appear on the home page, on a phone too", async ({ page }) => {
  const db = serviceDb();
  const tag = randomUUID().slice(0, 8);
  const path = `dishes/test-${tag}.png`;
  const uploaded = await db.storage.from("menu-photos").upload(path, PIXEL, { contentType: "image/png" });
  expect(uploaded.error).toBeNull();
  const category = await db
    .from("categories")
    .insert({ slug: `test-drinks-${tag}`, name: `Test drinks ${tag}`, sort_order: 9999 })
    .select("id")
    .single();
  const drink = await db
    .from("menu_items")
    .insert({
      category_id: category.data!.id,
      slug: `test-lassi-${tag}`,
      name: `Test lassi ${tag}`,
      price_paise: 6000,
      diet: "veg",
      art: { kind: "glass", a: "#ffb52e", b: "#f08c00" },
      photo_path: path,
    })
    .select("id, name")
    .single();
  const feast = await createTempFeast(drink.data!.id);
  try {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => localStorage.setItem("fc-intro", "1"));
    const errors = watchForErrors(page);
    await page.goto("/");

    const feasts = page.getByRole("region", { name: "Feasts" });
    await expect(feasts.getByRole("heading", { name: feast.name })).toBeVisible();
    await expect(page.getByRole("region", { name: "Drinks" }).getByRole("heading", { name: drink.data!.name })).toBeVisible();
    await expect(page.getByRole("region", { name: "Gallery" }).getByRole("img", { name: drink.data!.name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await feasts.getByRole("button", { name: `Add to order: ${feast.name}` }).click();
    await page.getByRole("banner").getByRole("button", { name: "Order 1" }).click();
    await expect(page.getByRole("dialog").getByTestId("order-total")).toHaveText("₹500");
    await page.keyboard.press("Escape");

    // The feast puts both of its plates on the table, with the dish's photo.
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Set your table" }).click();
    await expect(page.getByText("2 plates")).toBeVisible();
    await page.getByRole("button", { name: "Flat", exact: true }).click();
    await expect(page.locator("svg[role='img'] image").filter({ visible: true })).toHaveCount(2);
    expect(errors).toEqual([]);
  } finally {
    await removeFeasts([feast.id]);
    await removeDishes([drink.data!.id]);
    await db.from("categories").delete().eq("id", category.data!.id);
    await db.from("activity_logs").delete().eq("entity_id", category.data!.id);
    await db.storage.from("menu-photos").remove([path]);
  }
});
