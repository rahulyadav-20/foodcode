/** Orders that come in on a delivery app and are typed in by staff. */
import { expect, test } from "@playwright/test";

import { createTempStaff, removeOrders, removeStaff } from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

test("a Zomato order is typed in, cooked and cancelled without a bill or refund of ours", async ({ page }, testInfo) => {
  const owner = await createTempStaff("owner");
  const name = `E2E app ${Math.random().toString(36).slice(2, 8)}`;
  const ref = String(Math.floor(1e9 + Math.random() * 9e9));
  const shot = (file: string) => page.screenshot({ path: testInfo.outputPath(`${file}.png`), fullPage: true });
  try {
    await stubPhotos(page);
    const errors = watchForErrors(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, owner);

    await page.goto("/admin/pos");
    const dish = page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" });
    const bill = page.getByRole("form", { name: "Bill" });
    const send = bill.getByRole("button", { name: "Send to kitchen" });
    await dish.click();
    await bill.getByText("Zomato", { exact: true }).click();
    await expect(bill.getByLabel("Mobile (optional)")).toHaveCount(0);
    await expect(bill.getByLabel("Discount in ₹")).toHaveCount(0);
    await expect(bill.getByRole("checkbox", { name: /Paid now/ })).toHaveCount(0);
    await send.click();
    await expect(bill.getByRole("alert")).toHaveText("Enter the order number from the app.");

    await bill.getByLabel("Order number in Zomato").fill(ref);
    await expect(bill.getByTestId("pos-total")).toHaveText("₹90");
    await send.click();
    await expect(bill.getByRole("alert")).toHaveText("Enter the order value shown in the app.");
    await bill.getByLabel(/^Order value in Zomato/).fill("105");
    await bill.getByLabel("Customer name (optional)").fill(name);
    await expect(bill.getByTestId("pos-total")).toHaveText("₹105");
    // Zomato's rates have not been given, so no share is made up.
    await expect(bill.getByText("Zomato’s rates are not set")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot("counter");
    await send.click();
    await expect(bill.getByRole("status").filter({ hasText: "sent to the kitchen" })).toContainText("₹105");

    // The same number cannot go in twice.
    await dish.click();
    await bill.getByLabel("Order number in Zomato").fill(ref);
    await bill.getByLabel(/^Order value in Zomato/).fill("105");
    await send.click();
    await expect(bill.getByRole("alert")).toContainText("already entered");

    await page.goto("/admin/kitchen");
    const ticket = page.locator("article[data-order]").filter({ hasText: ref });
    await expect(ticket).toContainText(`Zomato · ${ref}`);
    await shot("kitchen");

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin/orders");
    const card = page.locator("[data-order]").filter({ hasText: ref });
    await expect(card).toContainText(`Zomato order ${ref}`);
    await expect(card).toContainText("through Zomato");
    await expect(card).toContainText("At menu prices: ₹90.");
    await expect(card.getByRole("button", { name: "Bill" })).toHaveCount(0);
    await card.screenshot({ path: testInfo.outputPath("card.png") });

    await card.getByText("More", { exact: true }).click();
    await card.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Cancel it in the Zomato app too.");
    await dialog.getByLabel("Reason").fill("The app cancelled it");
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    const finished = page.getByRole("region", { name: "Finished today" }).locator("[data-order]").filter({ hasText: ref });
    await expect(finished).toContainText("Cancelled");
    await expect(finished).not.toContainText("Give it back");
    await expect(finished.getByRole("button", { name: "Refund" })).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});

test("a Toing order shows what the restaurant gets, at the counter, on the order and in the report", async ({ page }, testInfo) => {
  const owner = await createTempStaff("owner");
  const name = `E2E toing ${Math.random().toString(36).slice(2, 8)}`;
  const ref = String(Math.floor(1e9 + Math.random() * 9e9));
  const shot = (file: string) => page.screenshot({ path: testInfo.outputPath(`${file}.png`), fullPage: true });
  try {
    await stubPhotos(page);
    const errors = watchForErrors(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, owner);

    await page.goto("/admin/pos");
    const bill = page.getByRole("form", { name: "Bill" });
    await page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" }).click();
    await bill.getByText("Toing", { exact: true }).click();
    await bill.getByLabel("Order number in Toing").fill(ref);
    await bill.getByLabel("Customer name (optional)").fill(name);
    await bill.getByLabel(/^Order value in Toing/).fill("325.25");
    // As on the restaurant's own Toing payout screen.
    const pays = bill.getByRole("region", { name: "What Toing pays" });
    for (const line of ["₹325.25", "−₹15.49", "−₹46.46", "−₹6.20", "−₹9.48", "−₹0.31", "₹247.31"]) {
      await expect(pays).toContainText(line);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot("toing-counter");
    await bill.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(bill.getByRole("status").filter({ hasText: "sent to the kitchen" })).toContainText("you get ₹247.31");

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin/orders");
    const card = page.locator("[data-order]").filter({ hasText: ref });
    await card.getByText("You get", { exact: true }).click();
    await expect(card).toContainText("Commission");
    await expect(card).toContainText("₹247.31");

    await page.goto("/admin/reports?period=1d");
    const channels = page.getByRole("navigation", { name: "Order channels" });
    await channels.getByRole("link", { name: "Toing" }).click();
    await expect(page).toHaveURL(/channels=toing/);
    await expect(channels.getByRole("link", { name: "Toing" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator('[data-figure="After delivery apps"]')).toBeVisible();
    await expect(page.locator('[data-figure="Expenses"]')).toHaveCount(0);
    const apps = page.getByRole("table", { name: "Delivery apps" });
    await expect(apps.getByRole("rowheader")).toHaveText(["Toing"]);
    // A second choice is added to the first, and the period keeps both.
    await channels.getByRole("link", { name: "Swiggy" }).click();
    await expect(page).toHaveURL(/channels=swiggy(,|%2C)toing/);
    await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "7D" }).click();
    await expect(page).toHaveURL(/period=7d&channels=swiggy(,|%2C)toing/);
    await shot("toing-report");

    const file = await page.request.get("/admin/reports/export?period=1d&channels=toing&format=csv");
    expect(file.ok()).toBe(true);
    expect(file.headers()["content-disposition"]).toContain("foodcode-1d-toing-");
    const csv = await file.text();
    expect(csv).toContain("Delivery apps");
    expect(csv).not.toContain("Swiggy,");

    await channels.getByRole("link", { name: "All orders" }).click();
    await expect(page.locator('[data-figure="Expenses"]')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});
