import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempStaff,
  createWebOrder,
  removeOrders,
  removeStaff,
  serviceDb,
  signedInDb,
  tempPhone,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

test("an allergy saved at the counter reaches the kitchen ticket", async ({ browser }) => {
  test.setTimeout(90_000);
  const [cashier, cook] = await Promise.all([createTempStaff("cashier"), createTempStaff("kitchen")]);
  const name = `E2E customer ${randomUUID().slice(0, 8)}`;
  const phone = tempPhone();
  try {
    const order = await createWebOrder(name, phone);
    const counter = await signedInDb(cashier);
    expect((await counter.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" })).error).toBeNull();
    await serviceDb().from("orders").update({ payment_status: "paid" }).eq("id", order.id).throwOnError();

    const kitchen = await browser.newPage();
    await signIn(kitchen, cook);
    await kitchen.goto("/admin/kitchen");
    const ticket = kitchen.locator(`[data-order="${order.order_no}"]`);
    await expect(ticket).toBeVisible();
    await expect(ticket).not.toContainText("Allergy");

    const desk = await browser.newPage({ viewport: { width: 360, height: 740 } });
    await signIn(desk, cashier);
    const errors = watchForErrors(desk);
    await desk.goto("/admin/customers");
    await desk.getByRole("textbox", { name: "Search by name or number" }).fill(phone.slice(3));
    await desk.getByRole("button", { name: "Search" }).click();
    await desk.getByRole("link", { name }).click();
    await expect(desk.getByRole("heading", { level: 1, name })).toBeVisible();
    const total = `₹${(order.total_paise / 100).toLocaleString("en-IN")}`;
    await expect(desk.locator("dl")).toContainText(total);
    await expect(desk.getByRole("region", { name: "Orders" })).toContainText(`#${order.order_no}`);

    const form = desk.getByRole("form", { name: "Allergies and notes" });
    await form.getByLabel("Allergies").fill("Peanuts");
    await form.getByLabel("Notes").fill("Likes it extra spicy");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText("Saved.")).toBeVisible();
    await desk.screenshot({ path: test.info().outputPath("customer.png"), fullPage: true });

    // Without being reloaded, and with nothing else about the person.
    await expect(ticket).toContainText("Allergy: Peanuts", { timeout: 20_000 });
    await expect(ticket).not.toContainText("extra spicy");
    await expect(ticket).not.toContainText(phone.slice(3));
    await kitchen.screenshot({ path: test.info().outputPath("kitchen.png") });

    await desk.goto(`/admin/orders?order=${order.order_no}`);
    await expect(desk.getByRole("region", { name: "Found order" })).toContainText("Allergy: Peanuts");
    await desk.goto(`/admin/customers?search=${phone.slice(3)}`);
    await expect(desk.getByRole("link", { name })).toContainText("Allergy: Peanuts");
    await desk.screenshot({ path: test.info().outputPath("customers.png") });
    // Nothing is wider than the phone.
    expect(await desk.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    expect(errors).toEqual([]);
    await Promise.all([kitchen.context().close(), desk.context().close()]);
  } finally {
    await removeOrders(name);
    await serviceDb().from("customers").delete().eq("phone", phone);
    await removeStaff([cashier, cook]);
  }
});
