/**
 * Stock and expenses, coupons and feedback, campaigns, attendance and the two
 * newer roles, as staff and customers use them.
 */
import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  removeCoupons,
  removeCustomers,
  removeDishes,
  removeIngredients,
  removeOrders,
  removeStaff,
  serviceDb,
  tempPhone,
} from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

const tag = () => randomUUID().slice(0, 8);

test("stock goes up with purchases and down with orders, wastage and counts", async ({ page }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const dish = await createTempDish(32000);
  const rice = `Test rice ${tag()}`;
  const customer = `E2E stock ${tag()}`;
  const db = serviceDb();
  const row = page.locator(`[data-ingredient="${rice}"]`);
  try {
    await signIn(page, owner);
    await stubPhotos(page);
    const errors = watchForErrors(page);

    await page.goto("/admin/inventory");
    await page.getByText("New ingredient", { exact: true }).click();
    await page.getByLabel("Ingredient name").fill(rice);
    await page.getByLabel("Warn when down to").fill("1");
    await page.getByRole("button", { name: "Add ingredient" }).click();
    await expect(row).toContainText("0 kg");
    await expect(row.getByText("Low", { exact: true })).toBeVisible();

    await page.goto("/admin/inventory/purchases");
    await page.getByLabel("Ingredient 1", { exact: true }).selectOption({ label: rice });
    await page.getByLabel("Quantity (kg)").fill("2");
    await page.getByLabel("Cost in ₹").fill("200");
    await page.getByRole("button", { name: "Save purchase" }).click();
    await expect(page.getByText("Purchase saved and stock added.")).toBeVisible();

    // What was bought is an expense at once, and the report shows it by day.
    await page.goto("/admin/expenses?period=1d");
    await expect(page.getByTestId("purchase-total")).toContainText("₹200");
    await expect(page.getByTestId("expense-total")).toContainText("₹200");
    await page.goto("/admin/reports?period=1d");
    await expect(page.getByRole("region", { name: "Inventory purchases" })).toContainText(rice);
    const bought = page.getByRole("table", { name: "Purchases by item" }).getByRole("row").filter({ hasText: rice });
    await expect(bought).toContainText("₹200");
    await expect(bought).toContainText("₹100");

    await page.goto(`/admin/inventory/recipes/${dish.id}`);
    await page.getByLabel(`${rice}, One plate, in g`).fill("200");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.getByText("Recipe saved.")).toBeVisible();

    // A counter order goes straight to the kitchen, so it takes stock at once.
    await page.goto("/admin/pos");
    await page.getByRole("button", { name: `${dish.name}, ₹320` }).click();
    await page.getByLabel("Customer name").fill(customer);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/sent to the kitchen/)).toBeVisible();
    await page.goto("/admin/inventory");
    await expect(row).toContainText("1.8 kg");

    // Cancelling asks what happens to the ingredients.
    const order = await db.from("orders").select("order_no").eq("customer_name", customer).single();
    await page.goto("/admin/orders");
    const card = page.locator(`[data-order="${order.data!.order_no}"]`);
    await card.getByText("More", { exact: true }).click();
    await card.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByLabel("Reason").fill("Customer left");
    await dialog.getByLabel("Put them back in stock").check();
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    await expect(card).toContainText("Cancelled");
    await page.goto("/admin/inventory");
    await expect(row).toContainText("2 kg");

    await page.goto("/admin/inventory/count");
    await page.getByLabel("Ingredient", { exact: true }).selectOption({ label: `${rice} (in g)` });
    await page.getByLabel("How much").fill("100");
    await page.getByLabel("Why").fill("Spilt");
    await page.getByRole("button", { name: "Record wastage" }).click();
    await expect(page.getByText("Wastage recorded.")).toBeVisible();
    await page.getByLabel(`Counted ${rice} in kg`).fill("0.5");
    await page.getByRole("button", { name: "Save count" }).click();
    await expect(page.getByText("Stock updated for 1 ingredient.")).toBeVisible();
    await page.goto("/admin/inventory");
    await expect(row).toContainText("0.5 kg");
    expect(errors).toEqual([]);
  } finally {
    await removeOrders(customer);
    const found = await db.from("ingredients").select("id").eq("name", rice);
    await removeIngredients(found.data?.map((entry) => entry.id) ?? []);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});

test("an expense is added and removed", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const note = `E2E ${tag()}`;
  try {
    await signIn(page, owner);
    const errors = watchForErrors(page);
    await page.goto("/admin/expenses?period=1d");
    await page.getByText("New expense", { exact: true }).click();
    await page.getByLabel("Category").selectOption("Gas");
    await page.getByLabel("Amount in ₹").fill("850");
    await page.getByLabel("Note").fill(note);
    await page.getByRole("button", { name: "Add expense" }).click();
    const line = page.getByRole("listitem").filter({ hasText: note });
    await expect(line).toContainText("₹850");
    await line.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(line).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await serviceDb().from("expenses").delete().eq("note", note);
    await removeStaff([owner]);
  }
});

test("a coupon lowers the bill, and the finished order can be rated", async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const code = `E2E${tag().toUpperCase()}`;
  const customer = `E2E coupon ${tag()}`;
  const phone = tempPhone();
  const db = serviceDb();
  try {
    const staff = await browser.newPage();
    await signIn(staff, owner);
    const errors = watchForErrors(staff);
    await staff.goto("/admin/growth");
    const form = staff.getByRole("form", { name: "New coupon" });
    await form.getByLabel("Code").fill(code.toLowerCase());
    await form.getByLabel("Percent or rupees").fill("10");
    await form.getByRole("button", { name: "Add coupon" }).click();
    await expect(form.getByText(`Coupon ${code} added.`)).toBeVisible();
    await expect(staff.locator(`[data-coupon="${code}"]`)).toContainText("10% off");

    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await stubPhotos(visitor);
    await visitor.goto("/menu");
    await visitor.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await visitor.goto("/checkout");
    await visitor.getByLabel("Your name").fill(customer);
    await visitor.getByLabel("Mobile number").fill(phone);
    await visitor.getByLabel("Coupon code (optional)").fill("NOSUCH");
    await visitor.getByRole("button", { name: "Apply" }).click();
    await expect(visitor.getByText("That coupon code cannot be used for this order.")).toBeVisible();
    await visitor.getByLabel("Coupon code (optional)").fill(code);
    await visitor.getByRole("button", { name: "Apply" }).click();
    await expect(visitor.getByText("Coupon takes off ₹9. You pay ₹81.")).toBeVisible();
    await visitor.getByRole("button", { name: /^Place order · ₹81/ }).click();
    await expect(visitor).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
    await expect(visitor.getByText(`Discount (${code})`)).toBeVisible();
    await expect(visitor.getByRole("form", { name: "Rate your order" })).toHaveCount(0);

    const order = await db.from("orders").select("id, order_no, total_paise, coupon_paise").eq("customer_name", customer).single();
    expect(order.data).toMatchObject({ total_paise: 8100, coupon_paise: 900 });
    for (const values of [
      { status: "accepted" as const },
      { status: "preparing" as const },
      { status: "ready" as const },
      { payment_status: "paid" as const, paid_at: new Date().toISOString() },
      { status: "completed" as const },
    ]) {
      expect((await db.from("orders").update(values).eq("id", order.data!.id)).error).toBeNull();
    }

    await visitor.reload();
    const rating = visitor.getByRole("form", { name: "Rate your order" });
    await rating.locator('label:has(input[value="4"])').click();
    await rating.getByLabel("Anything to add? (optional)").fill(`Tasty ${code}`);
    await rating.getByRole("button", { name: "Send" }).click();
    await expect(visitor.getByText(/Thank you for telling us/)).toBeVisible();

    await staff.goto("/admin/growth/feedback");
    await expect(staff.getByRole("listitem").filter({ hasText: `Tasty ${code}` })).toContainText("4 out of 5");
    expect(errors).toEqual([]);
    await Promise.all([staff.close(), visitor.close()]);
  } finally {
    await removeOrders(customer);
    await removeCoupons([code]);
    await removeCustomers([phone]);
    await removeStaff([owner]);
  }
});

test("a campaign reaches only those who agreed, and they can stop it", async ({ browser }) => {
  const owner = await createTempStaff("owner");
  const title = `E2E ${tag()}`;
  const [agreed, silent] = [tempPhone(), tempPhone()];
  const db = serviceDb();
  try {
    await db.from("customers").insert([
      { phone: agreed, name: "Agreed guest", marketing_ok: true },
      { phone: silent, name: "Silent guest", marketing_ok: false },
    ]);
    const context = await browser.newContext();
    // Nothing is sent: the test stops at the WhatsApp link.
    await context.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
    const staff = await context.newPage();
    await signIn(staff, owner);
    await staff.goto("/admin/growth/campaigns");
    const form = staff.getByRole("form", { name: "New campaign" });
    await form.getByLabel("Title (only you see it)").fill(title);
    await form.getByLabel("Message").fill("Ten percent off this week.");
    await form.getByRole("button", { name: "Save campaign" }).click();

    const campaign = staff.locator(`[data-campaign="${title}"]`);
    // The newest campaign is open; another test may have added one since.
    await expect(campaign).toBeVisible();
    if ((await campaign.getAttribute("open")) === null) await campaign.locator("summary").click();
    await expect(campaign).toContainText(agreed);
    await expect(staff.getByText(silent)).toHaveCount(0);

    const popup = staff.waitForEvent("popup");
    await campaign.getByRole("listitem").filter({ hasText: agreed }).getByRole("button").click();
    const whatsapp = await popup;
    await whatsapp.waitForURL(/^https:\/\/wa\.me\//);
    const sent = new URL(whatsapp.url());
    expect(sent.pathname).toBe(`/${agreed.slice(1)}`);
    const text = sent.searchParams.get("text")!;
    expect(text).toContain("Ten percent off this week.");

    const visitor = await context.newPage();
    await visitor.goto(new URL(text.match(/https?:\/\/\S+\/stop\/[0-9a-f-]{36}/)![0]).pathname);
    await visitor.getByRole("button", { name: "Stop offers" }).click();
    await expect(visitor.getByText("Done. We will not send you offers.")).toBeVisible();

    await staff.reload();
    await expect(staff.getByRole("heading", { level: 1, name: "Campaigns" })).toBeVisible();
    await expect(staff.getByText(agreed)).toHaveCount(0);
    await context.close();
  } finally {
    await db.from("campaigns").delete().eq("title", title);
    await removeCustomers([agreed, silent]);
    await removeStaff([owner]);
  }
});

test("each role sees its own screens, and records attendance", async ({ browser }) => {
  test.setTimeout(90_000);
  const [manager, keeper] = await Promise.all([createTempStaff("manager"), createTempStaff("store_keeper")]);
  try {
    const boss = await browser.newPage();
    await signIn(boss, manager);
    const errors = watchForErrors(boss);
    const links = boss.getByRole("navigation", { name: "Admin" }).getByRole("link");
    await expect(links.filter({ hasText: "Reports" })).toBeVisible();
    await expect(links.filter({ hasText: "Staff" })).toHaveCount(0);
    await boss.goto("/admin/staff");
    await expect(boss).toHaveURL(/\/admin\/no-access$/);
    await boss.goto("/admin/reports?period=30d");
    await expect(boss.locator('[data-figure="Sales"]')).toBeVisible();
    await expect(boss.locator('[data-figure="Profit"]')).toHaveCount(0);

    const stores = await browser.newPage();
    await signIn(stores, keeper);
    await expect(stores).toHaveURL(/\/admin\/inventory$/);
    await expect(stores.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveText(["Inventory", "Attendance"]);
    // "Overview" is not theirs, so it leads back to their own screen.
    await stores.goto("/admin");
    await expect(stores).toHaveURL(/\/admin\/inventory$/);
    for (const path of ["/admin/orders", "/admin/reports", "/admin/expenses", "/admin/menu"]) {
      await stores.goto(path);
      await expect(stores).toHaveURL(/\/admin\/no-access$/);
    }

    await stores.goto("/admin/attendance");
    await stores.getByRole("button", { name: "Check in" }).click();
    await expect(stores.getByText(/You checked in at/)).toBeVisible();
    await stores.getByRole("button", { name: "Check out" }).click();
    await expect(stores.getByText("You are not checked in.")).toBeVisible();
    await expect(stores.getByRole("region", { name: "Shifts" })).toContainText(keeper.name);

    await boss.goto("/admin/attendance");
    await expect(boss.getByRole("region", { name: "Shifts" })).toContainText(keeper.name);
    expect(errors).toEqual([]);
    await Promise.all([boss.close(), stores.close()]);
  } finally {
    await removeStaff([manager, keeper]);
  }
});
