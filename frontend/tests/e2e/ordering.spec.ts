/**
 * Ordering from a phone through to the kitchen, counter orders and tables.
 * The restaurant is kept open by global setup.
 */
import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type Page } from "@playwright/test";

import {
  createTempStaff,
  createTempTable,
  createWebOrder,
  removeOrders,
  removeStaff,
  removeTables,
  serviceDb,
  tempPhone,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

const PHONE = { width: 390, height: 844 };
const tag = () => `E2E ${randomUUID().slice(0, 8)}`;

async function savedOrders(name: string) {
  const { data, error } = await serviceDb()
    .from("orders")
    .select("order_no, type, status, total_paise, payment_status, table_name, tracking_token")
    .eq("customer_name", name);
  if (error) throw error;
  return data;
}

async function staffPage(browser: Browser, member: TempStaff, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, member);
  await page.goto(path);
  return page;
}

// Its own number, so orders from other tests do not fill its places in the queue.
const GUEST = tempPhone().slice(3);

async function fillContact(page: Page, name: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Mobile number").fill(`${GUEST.slice(0, 5)} ${GUEST.slice(5)}`);
}

const placeButton = (page: Page) => page.getByRole("button", { name: /^Place order/ });

test("an order from a table's phone reaches admin and the kitchen without a refresh", async ({ browser }) => {
  test.setTimeout(90_000);
  const [owner, kitchen] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen")]);
  const table = await createTempTable();
  const name = tag();
  try {
    const admin = await staffPage(browser, owner, "/admin/orders");
    const cooks = await staffPage(browser, kitchen, "/admin/kitchen");
    const errors = [watchForErrors(admin), watchForErrors(cooks)];

    const context = await browser.newContext({ viewport: PHONE, hasTouch: true });
    const phone = await context.newPage();
    await stubPhotos(phone);
    errors.push(watchForErrors(phone));
    // Scanning the table's QR code.
    await phone.goto(`/t/${table.code}`);
    await expect(phone).toHaveURL(/\/menu$/);
    await expect(phone.getByText(`Ordering for ${table.name}`)).toBeVisible();
    await phone.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" }).click();
    await phone.getByRole("button", { name: /^View order: 1 item, ₹50/ }).click();
    await phone.getByRole("dialog").getByRole("link", { name: "Checkout" }).click();
    await expect(phone.getByRole("radio", { name: "Dine-in" })).toBeChecked();
    // Delivery is off, so it is not offered.
    await expect(phone.getByRole("radio", { name: /Delivery/ })).toHaveCount(0);
    await fillContact(phone, name);
    await placeButton(phone).click();

    await expect(phone).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
    await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Waiting for the restaurant");
    const [order] = await savedOrders(name);
    expect(order).toMatchObject({ type: "dine_in", table_name: table.name, total_paise: 5000 });

    // Neither staff screen is reloaded from here on.
    const card = admin.locator(`[data-order="${order.order_no}"]`);
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toContainText(name);
    await card.getByRole("button", { name: "Accept" }).click();

    const ticket = cooks.locator(`[data-order="${order.order_no}"]`);
    await expect(ticket).toBeVisible({ timeout: 20_000 });
    await expect(ticket).toContainText(table.name);
    await expect(ticket).toContainText("1 × Veg Manchow Soup (Half)");
    await expect(cooks.getByText("₹")).toHaveCount(0);
    await expect(cooks.getByText(name)).toHaveCount(0);
    await ticket.getByRole("button", { name: "Start cooking" }).click();
    await ticket.getByRole("button", { name: "Ready" }).click();

    await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Ready", { timeout: 15_000 });
    // It cannot be completed until it is paid.
    await expect(card.getByRole("button", { name: "Complete" })).toHaveCount(0);
    await card.getByRole("button", { name: "Payment received" }).click();
    await card.getByRole("button", { name: "Complete" }).click();
    await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Completed", { timeout: 15_000 });
    await expect(phone.getByText("Paid. Thank you.")).toBeVisible();

    expect(errors.flat()).toEqual([]);
    await Promise.all([context.close(), admin.context().close(), cooks.context().close()]);
  } finally {
    await removeOrders(name);
    await removeTables([table.id]);
    await removeStaff([owner, kitchen]);
  }
});

test("a price sent by the browser is ignored, and a double tap makes one order", async ({ page }) => {
  const name = tag();
  try {
    let sent: { url: string; headers: Record<string, string>; body: string } | null = null;
    await page.route("**/checkout", async (route) => {
      const request = route.request();
      const headers = request.headers();
      if (request.method() !== "POST" || !("next-action" in headers)) return route.continue();
      // Claim that everything costs one paisa.
      const [order] = JSON.parse(request.postData()!);
      const body = JSON.stringify([
        { ...order, totalPaise: 1, total_paise: 1, lines: order.lines.map((line: object) => ({ ...line, pricePaise: 1, price_paise: 1 })) },
      ]);
      sent = { url: request.url(), headers, body };
      await route.continue({ postData: body });
    });

    await page.goto("/menu");
    await page.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await page.goto("/checkout");
    await fillContact(page, name);
    await placeButton(page).dblclick();
    await expect(page).toHaveURL(/\/order\//);

    let orders = await savedOrders(name);
    expect(orders).toHaveLength(1);
    expect(orders[0].total_paise).toBe(9000);

    // The very same request again, as a retry on a bad connection would send it.
    const { url, headers, body } = sent!;
    const again = await page.request.post(url, {
      headers: { "next-action": headers["next-action"], "content-type": headers["content-type"], accept: "text/x-component" },
      data: Buffer.from(body),
    });
    expect(await again.text()).toContain(orders[0].tracking_token);
    orders = await savedOrders(name);
    expect(orders).toHaveLength(1);
  } finally {
    await removeOrders(name);
  }
});

test("a cashier bills at the counter, and rejects a website order with a reason", async ({ page }) => {
  const cashier = await createTempStaff("cashier");
  const name = tag();
  try {
    const web = await createWebOrder(name);
    await signIn(page, cashier);
    const nav = page.getByRole("navigation", { name: "Admin" });
    await expect(nav.getByRole("link")).toHaveText(["Overview", "Orders", "Counter", "Bookings", "Customers", "Closing", "Settings", "Attendance"]);
    for (const path of ["/admin/tables", "/admin/kitchen"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/admin\/no-access$/);
    }
    const errors = watchForErrors(page);

    await page.goto("/admin/pos");
    await page.getByRole("searchbox", { name: "Search dishes" }).fill("manchow soup");
    const add = page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" });
    await add.click();
    await add.click();
    const bill = page.getByRole("form", { name: "Bill" });
    await bill.getByLabel("Discount in ₹").fill("30");
    await expect(bill.getByTestId("pos-total")).toHaveText("₹150");
    await bill.getByText("Phone", { exact: true }).click();
    await expect(bill.getByRole("radio", { name: "Phone" })).toBeChecked();
    await bill.getByLabel("Customer name").fill(`${name} phone`);
    await bill.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(bill.getByRole("alert")).toHaveText("A phone order needs the caller's number.");
    await bill.getByLabel("Mobile number").fill("9876543210");
    await bill.getByLabel("Paid now (cash or card machine)").check();
    await bill.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(bill.getByRole("status")).toContainText("sent to the kitchen · ₹150");

    const [counter] = await savedOrders(`${name} phone`);
    expect(counter).toMatchObject({ status: "accepted", payment_status: "paid", total_paise: 15000 });

    await page.goto("/admin/orders");
    const card = page.locator(`[data-order="${web.order_no}"]`);
    await expect(card.getByRole("link", { name: "Reply on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);
    await card.getByText("More", { exact: true }).click();
    await card.getByRole("button", { name: "Reject" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByLabel("Reason").fill("Out of chicken today");
    await dialog.getByRole("button", { name: "Reject" }).click();
    await expect(card).toContainText("Reason: Out of chicken today");
    await expect(card.getByRole("button")).toHaveCount(0);

    await page.goto(`/order/${web.token}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rejected");
    await expect(page.getByText("Reason: Out of chicken today")).toBeVisible();
    // The private link shows the food, not who ordered it.
    await expect(page.getByText(name)).toHaveCount(0);
    await expect(page.getByText("98765")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await removeOrders(name);
    await removeStaff([cashier]);
  }
});

test("the owner adds a table, gets its QR code, and can switch it off", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const name = `Test table ${randomUUID().slice(0, 8)}`;
  try {
    await signIn(page, owner);
    await page.goto("/admin/tables");
    const adding = page.getByRole("form", { name: "Add table" });
    await adding.getByLabel("New table name").fill(name);
    await adding.getByLabel("Number of seats").fill("2");
    await adding.getByRole("button", { name: "Add table" }).click();
    await expect(adding.getByText(`Added ${name}.`)).toBeVisible();

    const item = page.locator(`[data-table="${name}"]`);
    await item.getByText("Code and edit").click();
    await expect(item.getByRole("img", { name: `QR code for ${name}` })).toHaveAttribute("src", /^data:image\/png;base64,/);
    const link = await item.getByRole("link", { name: /\/t\/[0-9a-f]{12}$/ }).getAttribute("href");

    await item.getByLabel("In use").uncheck();
    await item.getByRole("button", { name: "Save" }).click();
    await expect(item.getByText(`${name} is switched off.`)).toBeVisible();
    await page.goto(new URL(link!).pathname);
    await expect(page.getByText("This table code is no longer in use.")).toBeVisible();
  } finally {
    const { data } = await serviceDb().from("restaurant_tables").select("id").eq("name", name);
    await removeTables(data?.map((row) => row.id) ?? []);
    await removeStaff([owner]);
  }
});
