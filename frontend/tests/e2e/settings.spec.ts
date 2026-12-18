/**
 * Changes that everyone ordering would notice, so these run after the other
 * tests and one at a time. Global setup puts the settings back.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

import { expect, test } from "@playwright/test";

import {
  createTempStaff,
  createWebOrder,
  keepSettings,
  removeCustomers,
  removeOrders,
  removeStaff,
  serviceDb,
  setSetting,
  tempPhone,
} from "../../../backend/tests/support";
import { signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

test("the owner sets a WhatsApp number, and ordering by WhatsApp saves the order first", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const name = `E2E ${randomUUID().slice(0, 8)}`;
  // Puts the restaurant's own number back afterwards.
  const restore = await keepSettings(["whatsapp_number", "delivery"]);
  // Nothing is sent to WhatsApp: the test stops at the link.
  await page.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
  try {
    await signIn(page, owner);
    await page.goto("/admin/website");
    const details = page.getByRole("form", { name: "Restaurant details" });
    await details.getByLabel("WhatsApp order number").fill("98123 45678");
    await details.getByLabel("Delivery PIN codes").fill("400001, 400002");
    await details.getByLabel("Delivery charge in ₹").fill("30");
    await details.getByRole("button", { name: "Save details" }).click();
    await expect(details.getByText("Saved. The website now shows these details.")).toBeVisible();
    const saved = await serviceDb().from("settings").select("key, value").in("key", ["whatsapp_number", "delivery"]);
    expect(Object.fromEntries(saved.data!.map((row) => [row.key, row.value]))).toEqual({
      whatsapp_number: "+919812345678",
      delivery: { pincodes: ["400001", "400002"], charge_paise: 3000 },
    });

    await page.goto("/menu");
    await page.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await page.goto("/checkout");
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Order on WhatsApp" }).click();
    await page.waitForURL(/^https:\/\/wa\.me\/919812345678\?text=/);

    const message = new URL(page.url()).searchParams.get("text")!;
    const { data: order } = await serviceDb().from("orders").select("order_no, tracking_token").eq("customer_name", name).single();
    expect(message).toContain(`FOOD CODE order #${order!.order_no}`);
    expect(message).toContain("1 x Veg Manchow Soup (Full) ₹90");
    expect(message).toContain("Total ₹90");
    expect(message).toContain(`/order/${order!.tracking_token}`);

    // Coming back from WhatsApp shows the order's progress.
    await page.goBack();
    await expect(page.getByText(`Order #${order!.order_no}`, { exact: true })).toBeVisible();
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
    await restore();
  }
});

test("pausing stops website orders until the owner resumes", async ({ browser }) => {
  const owner = await createTempStaff("owner");
  try {
    const staff = await browser.newPage();
    await signIn(staff, owner);
    await staff.goto("/admin/orders");
    await staff.getByRole("button", { name: "Pause online orders" }).click();
    await expect(staff.getByText("Online ordering is paused", { exact: true })).toBeVisible();

    const visitor = await browser.newPage();
    await visitor.goto("/menu");
    await visitor.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await visitor.goto("/checkout");
    await expect(visitor.getByText("Online ordering is paused for now.")).toBeVisible();
    await expect(visitor.getByRole("button", { name: /^Place order/ })).toBeDisabled();

    await staff.getByRole("button", { name: "Resume online orders" }).click();
    await expect(staff.getByRole("button", { name: "Pause online orders" })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("button", { name: /^Place order/ })).toBeEnabled();
    await Promise.all([staff.close(), visitor.close()]);
  } finally {
    await setSetting("ordering_paused", false);
    await removeStaff([owner]);
  }
});

/** The text of one file inside an .xlsx zip. */
function inside(zip: Buffer, name: string) {
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
    const size = zip.readUInt32LE(at + 18);
    const length = zip.readUInt16LE(at + 26);
    const start = at + 30 + length;
    if (zip.toString("utf8", at + 30, start) === name) return inflateRawSync(zip.subarray(start, start + size)).toString();
    at = start + size;
  }
  throw new Error(`${name} is missing`);
}

// Runs alone, so no other test adds a sale between the screen and the files.
test("the Excel and CSV files have the same totals as the screen", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const name = `E2E report ${randomUUID().slice(0, 8)}`;
  try {
    const order = await createWebOrder(name);
    await serviceDb().from("orders").update({ payment_status: "paid", paid_at: new Date().toISOString() }).eq("id", order.id);
    await signIn(page, owner);
    await page.goto("/admin/reports?period=1d");
    for (const period of ["1D", "3D", "7D", "30D"]) {
      await expect(page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: period, exact: true })).toBeVisible();
    }
    await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "7D", exact: true }).click();
    await expect(page).toHaveURL(/period=7d/);
    const summary = page.getByRole("table", { name: "Summary" });
    const amount = async (label: string) =>
      Number((await summary.getByRole("row", { name: new RegExp(`^${label} `) }).getByRole("cell").first().innerText())
        .replace("−", "-")
        .replace(/[₹,\s]/g, ""));
    const sales = await amount("Sales");
    const profit = await amount("Profit");
    expect(sales).toBeGreaterThan(0);

    const save = async (label: string) => {
      const waiting = page.waitForEvent("download");
      await page.getByRole("link", { name: label }).click();
      const download = await waiting;
      return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
    };
    const csv = await save("CSV");
    expect(csv.name).toMatch(/^foodcode-7d-\d{4}-\d{2}-\d{2}\.csv$/);
    const text = csv.bytes.toString("utf8");
    expect(Number(text.match(/^Sales,([\d.]+),/m)![1])).toBe(sales);
    expect(Number(text.match(/^Profit,(-?[\d.]+),/m)![1])).toBe(profit);

    const excel = await save("Excel");
    expect(excel.name).toMatch(/\.xlsx$/);
    const sheet = inside(excel.bytes, "xl/worksheets/sheet1.xml");
    // The first data row is Sales: column B.
    expect(Number(sheet.match(/<c r="B2" s="2"><v>([\d.]+)<\/v>/)![1])).toBe(sales);
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});

test("loyalty points are earned, checked by a code and used at the counter", async ({ browser }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const name = `E2E points ${randomUUID().slice(0, 8)}`;
  const phone = tempPhone();
  const restore = await keepSettings(["loyalty"]);
  const db = serviceDb();
  try {
    await setSetting("loyalty", { enabled: true, points_per_100: 100, paise_per_point: 100, min_points: 10 });
    // A past order of ₹90 earns 90 points.
    const dish = await db.from("menu_items").select("id").eq("slug", "veg-manchow-soup").single();
    const made = await db.rpc("place_order", {
      p_order: { idempotency_key: randomUUID(), type: "takeaway", name, phone },
      p_lines: [{ type: "dish", id: dish.data!.id, sizeId: null, addonIds: [], qty: 1 }],
    });
    expect(made.error).toBeNull();
    const id = (made.data as { id: string }).id;
    for (const values of [
      { status: "accepted" as const },
      { status: "preparing" as const },
      { status: "ready" as const },
      { payment_status: "paid" as const, paid_at: new Date().toISOString() },
      { status: "completed" as const },
    ]) {
      await db.from("orders").update(values).eq("id", id);
    }

    const context = await browser.newContext();
    await context.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
    const page = await context.newPage();
    await signIn(page, owner);
    await page.goto("/admin/pos");
    await page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" }).click();
    await page.getByLabel("Customer name").fill(name);
    await page.getByLabel("Mobile (optional)").fill(phone);
    await page.getByRole("button", { name: "Check points" }).click();
    await expect(page.getByText("90 points")).toBeVisible();

    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    const whatsapp = await popup;
    await whatsapp.waitForURL(/^https:\/\/wa\.me\//);
    const code = new URL(whatsapp.url()).searchParams.get("text")!.match(/code is (\d{6})/)![1];
    await page.getByLabel("Code from the customer").fill(code);
    await page.getByRole("button", { name: "Confirm code" }).click();
    await expect(page.getByLabel("Points to use")).toHaveValue("90");
    await page.getByLabel("Points to use").fill("40");
    await expect(page.getByTestId("pos-total")).toHaveText("₹50");
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/sent to the kitchen · ₹50/)).toBeVisible();

    const customer = await db.from("customers").select("loyalty_transactions(points)").eq("phone", phone).single();
    expect(customer.data!.loyalty_transactions.reduce((sum, row) => sum + row.points, 0)).toBe(50);
    await context.close();
  } finally {
    await removeOrders(name);
    await removeCustomers([phone]);
    await removeStaff([owner]);
    await restore();
  }
});
