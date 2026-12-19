import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempStaff,
  createWebOrder,
  removeOrders,
  removeStaff,
  serviceDb,
  signedInDb,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

test("the cook sets the cooking time before and while cooking, and the customer is told", async ({ browser }) => {
  test.setTimeout(90_000);
  const [owner, cook] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen")]);
  const name = `E2E cooking ${randomUUID().slice(0, 8)}`;
  try {
    const order = await createWebOrder(name);
    const counter = await signedInDb(owner);
    expect((await counter.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" })).error).toBeNull();

    const customer = await browser.newPage();
    const errors = watchForErrors(customer);
    await customer.goto(`/order/${order.token}`);
    await expect(customer.getByText("Cooking takes about 10 minutes.")).toBeVisible();
    const wait = customer.getByRole("timer");
    await expect(wait).toHaveText("10 min");

    const kitchen = await browser.newPage();
    await signIn(kitchen, cook);
    const kitchenErrors = watchForErrors(kitchen);
    await kitchen.goto("/admin/kitchen");
    const ticket = kitchen.locator(`[data-order="${order.order_no}"]`);
    await expect(ticket).toContainText("10 min");
    await ticket.getByRole("button", { name: "+5 min" }).click();
    await expect(ticket).toContainText("15 min");
    await ticket.getByRole("button", { name: "Start cooking" }).click();
    const timer = ticket.getByRole("timer");
    await expect(timer).toHaveText(/^1[45]:\d\d left$/);
    await ticket.getByRole("button", { name: "−5 min" }).click();
    await expect(timer).toHaveText(/^(10|9):\d\d left$/);
    await expect(customer.getByText("Ready in about 10 minutes.")).toBeVisible({ timeout: 15_000 });
    // The customer's countdown follows the cook's change, and moves by itself.
    await expect(wait).toHaveText(/^(10|9):\d\d$/);
    const shown = await wait.textContent();
    await expect(wait).not.toHaveText(shown!);
    await customer.setViewportSize({ width: 360, height: 740 });
    await customer.screenshot({ path: test.info().outputPath("wait.png") });

    // Twelve minutes on, with ten to cook it.
    await serviceDb()
      .from("orders")
      .update({ cooking_started_at: new Date(Date.now() - 12 * 60_000).toISOString() })
      .eq("id", order.id);
    await expect(timer).toHaveText(/^Time up: 2:\d\d over$/, { timeout: 20_000 });
    await expect(customer.getByText("Almost ready.")).toBeVisible({ timeout: 15_000 });
    await expect(wait).toHaveCount(0);
    // Five more are counted from now.
    await ticket.getByRole("button", { name: "+5 min" }).click();
    await expect(timer).toHaveText(/^5:\d\d left$/);

    const admin = await browser.newPage();
    await signIn(admin, owner);
    await admin.goto("/admin/orders");
    await expect(admin.locator(`[data-order="${order.order_no}"]`).getByRole("timer")).toHaveText(/left$/);

    await ticket.getByRole("button", { name: "Ready" }).click();
    await expect(ticket.getByRole("button", { name: "+5 min" })).toHaveCount(0);
    await expect(ticket.getByRole("timer")).toHaveCount(0);

    expect([...errors, ...kitchenErrors]).toEqual([]);
    await Promise.all([customer.context().close(), kitchen.context().close(), admin.context().close()]);
  } finally {
    await removeOrders(name);
    await removeStaff([owner, cook]);
  }
});
