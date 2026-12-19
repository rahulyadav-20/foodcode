import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempTable,
  createWebOrder,
  removeCustomers,
  removeOrders,
  removeTables,
  serviceDb,
  tempPhone,
} from "../../../backend/tests/support";

test("a phone number with too many orders waiting is asked to call", async ({ page }) => {
  const phone = tempPhone();
  const name = `Test queue ${randomUUID().slice(0, 8)}`;
  try {
    for (let i = 0; i < 3; i += 1) await createWebOrder(`${name} ${i}`, phone);
    await page.goto("/menu");
    await page.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" }).click();
    await page.goto("/checkout");
    await page.locator("label", { has: page.getByRole("radio", { name: "Takeaway" }) }).click();
    await page.getByLabel("Your name").fill(`${name} more`);
    await page.getByLabel("Mobile number").fill(phone.slice(3));
    await page.getByRole("button", { name: /^Place order/ }).click();
    await expect(page.getByText("You already have 3 orders waiting. Please call us to add more.")).toBeVisible();
    const made = await serviceDb().from("orders").select("id").eq("customer_phone", phone);
    expect(made.data).toHaveLength(3);
  } finally {
    await removeOrders(name);
    await removeCustomers([phone]);
  }
});

test("a phone number with too many bookings waiting is asked to call", async ({ page }) => {
  const phone = tempPhone();
  const table = await createTempTable();
  try {
    const rows = [3, 4, 5].map((days) => {
      const start = Date.now() + days * 86_400_000;
      return {
        idempotency_key: randomUUID(),
        source: "web",
        status: "pending" as const,
        table_id: table.id,
        table_name: table.name,
        starts_at: new Date(start).toISOString(),
        ends_at: new Date(start + 3_600_000).toISOString(),
        guests: 2,
        customer_name: "Test queue",
        customer_phone: phone,
      };
    });
    await serviceDb().from("reservations").insert(rows).throwOnError();

    await page.goto("/book");
    await page.getByRole("radio", { name: new RegExp(table.name) }).check();
    await page.getByLabel("Your name").fill("Test one too many");
    await page.getByLabel("Mobile number").fill(phone.slice(3));
    await page.getByRole("button", { name: "Book table" }).click();
    await expect(page.getByText("You already have 3 bookings waiting. Please call us to add more.")).toBeVisible();
    const made = await serviceDb().from("reservations").select("id").eq("customer_phone", phone);
    expect(made.data).toHaveLength(3);
  } finally {
    await removeTables([table.id]);
    await removeCustomers([phone]);
  }
});
