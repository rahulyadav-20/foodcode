/**
 * Changes that everyone ordering would notice, so these run after the other
 * tests and one at a time. Global setup puts the settings back.
 */
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

import { expect, test } from "@playwright/test";

import {
  createTempStaff,
  createWebOrder,
  keepSettings,
  removeCoupons,
  removeCustomers,
  removeOrders,
  removeStaff,
  serviceDb,
  setSetting,
  tempPhone,
} from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

test.describe.configure({ mode: "serial" });

test("the owner sets a WhatsApp number, and only delivery is ordered by WhatsApp, saved first", async ({ page }) => {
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
    await details.getByRole("button", { name: "Save details" }).click();
    await expect(details.getByText("Saved. The website now shows these details.")).toBeVisible();
    const saved = await serviceDb().from("settings").select("value").eq("key", "whatsapp_number").single();
    expect(saved.data!.value).toBe("+919812345678");

    await setSetting("delivery", { ...DELIVERY, website: false, whatsapp: true, cash: true });
    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation(NEAR);
    await page.goto("/menu");
    await page.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await page.goto("/checkout");
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Mobile number").fill(tempPhone().slice(3));
    // Takeaway and the table are ordered on the website, not in a chat.
    await expect(page.getByRole("button", { name: /^Place order/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Order on WhatsApp" })).toHaveCount(0);
    await page.locator("label", { has: page.getByRole("radio", { name: "Delivery" }) }).click();
    await page.getByLabel("Delivery address").fill("1 Test Lane, Test Town");
    await page.getByRole("button", { name: "Share my location" }).click();
    await page.getByRole("button", { name: "Order on WhatsApp" }).click();
    await page.waitForURL(/^https:\/\/wa\.me\/919812345678\?text=/);

    const message = new URL(page.url()).searchParams.get("text")!;
    const { data: order } = await serviceDb().from("orders").select("order_no, tracking_token").eq("customer_name", name).single();
    expect(message).toContain(`FOOD CODE order #${order!.order_no}`);
    expect(message).toContain("1 x Veg Manchow Soup (Full) ₹90");
    expect(message).toContain("Total ₹120");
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

/** The restaurant, a place about 1 km north of it, and one about 6 km north. */
const SHOP = { latitude: 19.1439067, longitude: 72.9928111 };
const NEAR = { ...SHOP, latitude: SHOP.latitude + 0.009 };
const FAR = { ...SHOP, latitude: SHOP.latitude + 0.054 };
const DELIVERY = { lat: SHOP.latitude, lng: SHOP.longitude, radius_km: 3.5, charge_paise: 3000 };
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";

test("the owner closes and opens the shop, and stops and starts delivery", async ({ browser }) => {
  const owner = await createTempStaff("owner");
  const restore = await keepSettings(["delivery", "delivery_paused"]);
  try {
    await setSetting("delivery", { ...DELIVERY, cash: true });
    const staff = await browser.newPage();
    await signIn(staff, owner);
    const shop = staff.getByRole("group", { name: "Shop" });
    const delivery = staff.getByRole("group", { name: "Delivery" });
    await shop.getByRole("button", { name: "Close shop" }).click();
    await expect(shop.getByText("Shop is closed", { exact: true })).toBeVisible();

    const visitor = await browser.newPage();
    await stubPhotos(visitor);
    await visitor.goto("/menu");
    await expect(visitor.getByText("We are closed right now.", { exact: false })).toBeVisible();
    await visitor.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await visitor.goto("/checkout");
    await expect(visitor.getByText("We are closed right now, so we cannot take online orders.")).toBeVisible();
    await expect(visitor.getByRole("button", { name: /^Place order/ })).toBeDisabled();

    await shop.getByRole("button", { name: "Open shop" }).click();
    await expect(shop.getByText("Shop is open", { exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("button", { name: /^Place order/ })).toBeEnabled();

    await staff.goto("/admin/orders");
    await delivery.getByRole("button", { name: "Stop delivery" }).click();
    await expect(delivery.getByText("Delivery is off", { exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByText("Delivery is off right now.")).toBeVisible();
    await expect(visitor.getByRole("radio", { name: "Delivery" })).toBeDisabled();

    await delivery.getByRole("button", { name: "Start delivery" }).click();
    await expect(delivery.getByText("Delivery is on", { exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("radio", { name: "Delivery" })).toBeEnabled();
    await Promise.all([staff.close(), visitor.close()]);
  } finally {
    await setSetting("ordering_paused", false);
    await restore();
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

const PAYMENT_SETTINGS = [
  "upi_vpa", "upi_payee_name", "delivery", "delivery_paused", "gstin", "fssai_number", "gst", "printer_width_mm",
  "alerts_enabled", "alert_numbers", "whatsapp_number",
];
/** The smallest picture there is, standing in for a payment screenshot. */
const SCREENSHOT = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("UPI delivery: the owner sets it up, the customer pays, staff check, bill, refund and close the day", async ({ browser }) => {
  test.setTimeout(150_000);
  const owner = await createTempStaff("owner");
  const cook = await createTempStaff("kitchen");
  const name = `E2E upi ${randomUUID().slice(0, 8)}`;
  const phone = tempPhone();
  const utr = String(randomInt(100_000_000_000, 999_999_999_999));
  const restore = await keepSettings(PAYMENT_SETTINGS);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  try {
    const staff = await browser.newPage();
    await signIn(staff, owner);
    const errors = watchForErrors(staff);
    await staff.goto("/admin/settings");
    const upi = staff.getByRole("form", { name: "UPI" });
    await upi.getByLabel("Business UPI ID").fill("test@upi");
    await upi.getByLabel("UPI account name").fill("Test Payee");
    await upi.getByRole("button", { name: "Save UPI" }).click();
    await expect(upi.getByText("Saved. Customers can now pay by UPI.")).toBeVisible();
    const bills = staff.getByRole("form", { name: "Bills" });
    await bills.getByLabel("GSTIN").fill("27ABCDE1234F1Z5");
    await bills.getByLabel("Bill printer paper").selectOption("58");
    await bills.getByRole("button", { name: "Save bill details" }).click();
    await expect(bills.getByText("Saved. New orders and bills use these.")).toBeVisible();
    const delivery = staff.getByRole("form", { name: "Delivery" });
    await delivery.getByLabel("Restaurant location").fill(`${SHOP.latitude}, ${SHOP.longitude}`);
    await delivery.getByLabel("Deliver within (km)").fill("3.5");
    await delivery.getByLabel("Delivery charge in ₹").fill("30");
    await delivery.getByRole("button", { name: "Save delivery" }).click();
    await expect(delivery.getByText("Saved. Delivery is set up.")).toBeVisible();

    // A phone, so that placing the order opens its UPI app.
    const handset = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: FAR, permissions: ["geolocation"], userAgent: ANDROID });
    const visitor = await handset.newPage();
    await stubPhotos(visitor);
    const opened: string[] = [];
    const devtools = await handset.newCDPSession(visitor);
    await devtools.send("Page.enable");
    devtools.on("Page.frameRequestedNavigation", ({ url }) => {
      if (url.startsWith("upi:")) opened.push(url);
    });
    const visitorErrors = watchForErrors(visitor);
    await visitor.goto("/menu");
    await visitor.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await visitor.goto("/checkout");
    await visitor.locator("label", { has: visitor.getByRole("radio", { name: "Delivery" }) }).click();
    await visitor.getByLabel("Your name").fill(name);
    await visitor.getByLabel("Mobile number").fill(phone);
    await visitor.getByLabel("Delivery address").fill("1 Test Lane, Test Town");
    const send = visitor.getByRole("button", { name: /^Place order · ₹120/ });
    await expect(send).toBeDisabled();
    await visitor.getByRole("button", { name: "Share my location" }).click();
    await expect(visitor.getByText(/You are 6\.\d km from us, too far for delivery/)).toBeVisible();
    await expect(send).toBeDisabled();
    await visitor.context().setGeolocation(NEAR);
    await visitor.getByRole("button", { name: "Share my location again" }).click();
    await expect(visitor.getByText("We deliver here.", { exact: false })).toBeVisible();
    await send.click();
    await expect(visitor).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
    await expect(visitor.getByRole("heading", { level: 1, name: "Waiting for payment" })).toBeVisible();

    // Sent to the UPI app without another tap, for this order's amount.
    await expect.poll(() => opened.length).toBe(1);
    expect(opened[0]).toContain("am=120.00");
    await visitor.reload();
    await visitor.waitForLoadState("networkidle");
    expect(opened).toHaveLength(1);
    // With no app here to take the link over, this browser drops taps on that tab,
    // so the customer comes back on their order link in a fresh one.
    const back = await handset.newPage();
    await stubPhotos(back);
    const backErrors = watchForErrors(back);
    await back.goto(visitor.url());
    await back.waitForLoadState("networkidle");

    const pay = back.getByRole("region", { name: "Pay by UPI" });
    await expect(pay).toContainText("Copy the UPI ID and send ₹120 from inside your app.");
    await expect(pay.getByRole("img", { name: "UPI QR code to pay ₹120 to Test Payee" })).toBeVisible();
    const link = await pay.getByRole("link", { name: "Pay with UPI app" }).getAttribute("href");
    expect(link).toMatch(/^upi:\/\/pay\?pa=test%40upi&pn=Test%20Payee&am=120\.00&cu=INR&tn=Order%20\d+$/);
    await pay.getByLabel(/12-digit UTR number/).fill(utr);
    await pay.getByLabel("Screenshot of the payment (optional)").setInputFiles({ name: "paid.png", mimeType: "image/png", buffer: SCREENSHOT });
    await pay.getByRole("button", { name: "Send UTR number" }).click();
    await expect(pay.getByText(`We have your UTR number ending ${utr.slice(-4)}.`, { exact: false })).toBeVisible();

    const order = await serviceDb().from("orders").select("id, order_no, payment_status, tracking_token").eq("customer_name", name).single();
    expect(order.data!.payment_status).toBe("unpaid");

    // On a computer there is the code to scan, and no app button.
    await staff.goto(`/order/${order.data!.tracking_token}`);
    await expect(staff.getByRole("img", { name: /^UPI QR code/ })).toBeVisible();
    await expect(staff.getByRole("button", { name: "Copy UPI ID" })).toBeVisible();
    await expect(staff.getByRole("link", { name: "Pay with UPI app" })).toHaveCount(0);

    await staff.goto("/admin/orders");
    // Counted in the alert, though its money is still to be checked.
    await expect(staff.getByTestId("new-orders")).toContainText("new order");
    const card = staff.locator(`[data-order="${order.data!.order_no}"]`);
    await expect(card).toContainText(utr);
    await expect(card).toContainText("Deliver to: 1 Test Lane, Test Town");
    await expect(card).toContainText("1.1 km away");
    await expect(card.getByRole("link", { name: "Directions" })).toHaveAttribute("href", new RegExp(`destination=${NEAR.latitude}`));
    // The delivery person gets the way there on WhatsApp.
    await card.getByText("Assign a rider").click();
    await card.getByLabel("Rider name").fill("Test rider");
    await card.getByLabel("Rider mobile").fill("9812300000");
    await card.getByRole("button", { name: "Assign rider" }).click();
    const toRider = card.getByRole("link", { name: "Send to rider on WhatsApp" });
    await expect(toRider).toHaveAttribute("href", /^https:\/\/wa\.me\/919812300000\?text=/);
    const toldRider = new URL((await toRider.getAttribute("href"))!).searchParams.get("text")!;
    expect(toldRider).toContain(`Directions: https://www.google.com/maps/dir/?api=1&destination=${NEAR.latitude}`);
    expect(toldRider).toContain("Not paid yet: ₹120.");
    await expect(card.getByRole("button", { name: "Accept" })).toHaveCount(0);
    const proof = await card.getByRole("link", { name: "See screenshot" }).getAttribute("href");
    const seen = await staff.request.get(proof!);
    expect([seen.status(), seen.headers()["content-type"]]).toEqual([200, "image/png"]);
    // Nobody else can open it: a visitor is sent to the sign-in page, kitchen staff are refused.
    const signedOut = await visitor.request.get(proof!, { maxRedirects: 0 });
    expect([signedOut.status(), signedOut.headers()["location"]]).toEqual([307, expect.stringContaining("/admin/login")]);
    const kitchen = await browser.newPage();
    await signIn(kitchen, cook);
    expect((await kitchen.request.get(proof!)).status()).toBe(403);
    await kitchen.close();

    await card.getByRole("button", { name: "Payment received" }).click();
    await expect(card.getByRole("list", { name: "Money" })).toContainText(`Paid ₹120 by UPI`);
    await card.getByRole("button", { name: "Accept" }).click();
    await expect(card.getByRole("button", { name: "Start cooking" })).toBeVisible();

    await card.getByRole("button", { name: "Bill" }).click();
    await expect(staff).toHaveURL(/\/bill$/);
    const bill = staff.getByTestId("bill");
    await expect(bill).toContainText("Tax invoice");
    await expect(bill).toContainText("GSTIN 27ABCDE1234F1Z5");
    await expect(bill).toContainText(/\d{4}-\d{2}\/\d{6}/);
    await expect(bill).toContainText("Delivery₹30");
    await expect(bill).toContainText("Paid₹120");
    await expect(staff.getByRole("button", { name: "Print 58 mm bill" })).toBeVisible();
    await staff.emulateMedia({ media: "print" });
    await expect(staff.getByRole("navigation", { name: "Admin" })).toBeHidden();
    await expect(bill).toBeVisible();
    await staff.emulateMedia({ media: "screen" });

    await staff.goto("/admin/orders");
    await card.getByText("More", { exact: true }).click();
    await card.getByRole("button", { name: "Refund" }).click();
    const dialog = staff.getByRole("alertdialog");
    await expect(dialog.getByLabel("Amount in ₹")).toHaveValue("120");
    await dialog.getByLabel("Amount in ₹").fill("30");
    await dialog.getByLabel("Why").fill("Test refund");
    await dialog.getByRole("button", { name: "Refund" }).click();
    await expect(card.getByRole("list", { name: "Money" })).toContainText("Refunded ₹30 by UPI: Test refund");

    await staff.goto("/admin/closing");
    await expect(staff.locator('[data-figure="UPI to match with your bank"]')).toContainText("₹");
    await staff.getByLabel("Cash counted in ₹").fill("0");
    await staff.getByRole("button", { name: "Close day" }).click();
    await expect(staff.getByText("Day closed.")).toBeVisible();
    await expect(staff.locator(`[data-day="${today}"]`)).toBeVisible();

    expect(errors).toEqual([]);
    expect(visitorErrors).toEqual([]);
    expect(backErrors).toEqual([]);
    await Promise.all([staff.close(), handset.close()]);
  } finally {
    await serviceDb().from("cash_closings").delete().eq("day", today);
    await removeOrders(name);
    await removeCustomers([phone]);
    await removeStaff([owner, cook]);
    await restore();
  }
});

test("delivery on WhatsApp lists every item, and shows in the admin panel", async ({ browser }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const name = `E2E chat ${randomUUID().slice(0, 8)}`;
  const phone = tempPhone();
  const restore = await keepSettings(PAYMENT_SETTINGS);
  try {
    await setSetting("whatsapp_number", "+919812345678");
    await setSetting("upi_vpa", null);
    await setSetting("delivery", { ...DELIVERY, pincodes: ["400708"], website: false, whatsapp: true, cash: false });

    // This customer is too far by distance, but their PIN code is listed.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: FAR, permissions: ["geolocation"] });
    await context.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
    const visitor = await context.newPage();
    await stubPhotos(visitor);
    await visitor.goto("/menu");
    await visitor.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" }).click();
    await visitor.getByRole("button", { name: /^Full ₹\d+: Chicken Lollipop$/ }).click();
    await visitor.goto("/checkout");
    await visitor.locator("label", { has: visitor.getByRole("radio", { name: "Delivery" }) }).click();
    await visitor.getByLabel("Your name").fill(name);
    await visitor.getByLabel("Mobile number").fill(phone);
    await visitor.getByLabel("Delivery address").fill("22 Test Road");
    const send = visitor.getByRole("button", { name: "Order on WhatsApp" });
    await visitor.getByLabel("PIN code").fill("400708");
    // Without a location there are no directions, so no order yet.
    await expect(send).toBeDisabled();
    await visitor.getByRole("button", { name: "Share my location" }).click();
    await expect(visitor.getByText("We deliver to PIN code 400708.")).toBeVisible();
    await visitor.getByLabel("PIN code").fill("400999");
    await expect(visitor.getByText("PIN code 400999 is not on our list either.", { exact: false })).toBeVisible();
    await expect(send).toBeDisabled();
    await visitor.getByLabel("PIN code").fill("400708");
    // Only the way the owner chose.
    await expect(visitor.getByRole("button", { name: /^Place order/ })).toHaveCount(0);
    await visitor.getByRole("button", { name: "Order on WhatsApp" }).click();
    await visitor.waitForURL(/^https:\/\/wa\.me\/919812345678\?text=/);

    const message = new URL(visitor.url()).searchParams.get("text")!;
    expect(message).toContain("Delivery");
    expect(message).toContain("1 x Veg Manchow Soup (Full) ₹90");
    expect(message).toMatch(/1 x Chicken Lollipop.* ₹\d+/);
    expect(message).toContain("Delivery charge ₹30");
    expect(message).toContain("Deliver to: 22 Test Road, 400708");
    expect(message).toContain("Directions: https://www.google.com/maps/dir/?api=1&destination=19.19");
    expect(message).toContain(`Name: ${name}, ${phone}`);
    expect(message).toContain("Payment: UPI");

    const order = await serviceDb().from("orders").select("order_no, status").eq("customer_name", name).single();
    expect(order.data!.status).toBe("payment_pending");
    const staff = await browser.newPage();
    await signIn(staff, owner);
    await staff.goto("/admin/orders");
    const card = staff.locator(`[data-order="${order.data!.order_no}"]`);
    await expect(card).toContainText("WhatsApp");
    await expect(card).toContainText("Deliver to: 22 Test Road, 400708");
    await Promise.all([context.close(), staff.close()]);
  } finally {
    await removeOrders(name);
    await removeCustomers([phone]);
    await removeStaff([owner]);
    await restore();
  }
});

test("a bill can be paid in two parts, and alerts are written without being sent", async ({ page }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const name = `E2E split ${randomUUID().slice(0, 8)}`;
  const restore = await keepSettings(PAYMENT_SETTINGS);
  try {
    await signIn(page, owner);
    const errors = watchForErrors(page);
    await page.goto("/admin/settings");
    const alerts = page.getByRole("form", { name: "Alerts" });
    await alerts.getByLabel("Alert numbers").fill("98123 45678");
    await alerts.getByLabel("Write alerts").check();
    await alerts.getByRole("button", { name: "Save alerts" }).click();
    await expect(alerts.getByText("Saved.")).toBeVisible();

    await page.goto("/admin/pos");
    await page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" }).click();
    await page.getByLabel("Customer name").fill(name);
    await page.getByLabel("Mobile (optional)").fill("9000000055");
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/sent to the kitchen/)).toBeVisible();

    const order = await serviceDb().from("orders").select("id, order_no").eq("customer_name", name).single();
    await page.goto("/admin/orders");
    const card = page.locator(`[data-order="${order.data!.order_no}"]`);
    await card.getByText("More", { exact: true }).click();
    await card.getByText("Split or pay another way").click();
    const part = card.getByRole("form", { name: "Part payment" });
    await part.getByLabel("Amount received in ₹").fill("40");
    await part.getByRole("button", { name: "Record this part" }).click();
    await expect(card.getByRole("list", { name: "Money" })).toContainText("Paid ₹40 by Cash");
    await expect(card.getByText("Not paid")).toBeVisible();
    await card.getByText("Split or pay another way").click();
    await expect(part.getByLabel("Amount received in ₹")).toHaveValue("50");
    await part.getByLabel("Paid by").selectOption("upi");
    await part.getByRole("button", { name: "Record this part" }).click();
    await expect(card.getByRole("list", { name: "Money" })).toContainText("Paid ₹50 by UPI");
    await expect(card.getByText("Paid", { exact: true })).toBeVisible();

    // The messages are handled just after the reply, so look until they are.
    await expect(async () => {
      await page.goto("/admin/settings");
      await expect(page.getByRole("list", { name: "Recent messages" })).toContainText("Test only, not sent", { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole("list", { name: "Recent messages" })).toContainText(`your order #${order.data!.order_no} is accepted`);

    // What the kitchen does is sent too.
    await page.goto("/admin/kitchen");
    const ticket = page.locator(`[data-order="${order.data!.order_no}"]`);
    await ticket.getByRole("button", { name: "Start cooking" }).click();
    await ticket.getByRole("button", { name: "Ready" }).click();
    await expect(ticket.getByRole("button")).toHaveCount(0);
    await expect(async () => {
      await page.goto("/admin/settings");
      const ready = page.getByRole("listitem").filter({ hasText: `your order #${order.data!.order_no} is ready` });
      await expect(ready).toContainText("Test only, not sent", { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    expect(errors).toEqual([]);
  } finally {
    await serviceDb().from("notifications").delete().not("id", "is", null);
    await removeOrders(name);
    await removeCustomers(["+919000000055"]);
    await removeStaff([owner]);
    await restore();
  }
});

test("a rider gets a delivery, picks it up, collects the cash and delivers it", async ({ browser }) => {
  test.setTimeout(120_000);
  const [owner, rider] = await Promise.all([createTempStaff("owner"), createTempStaff("rider")]);
  const name = `E2E rider ${randomUUID().slice(0, 8)}`;
  const phone = tempPhone();
  const restore = await keepSettings(["delivery"]);
  try {
    await setSetting("delivery", { ...DELIVERY, cash: true });
    const dish = await serviceDb().from("menu_items").select("id").eq("slug", "chicken-lollipop").single();
    const placed = await serviceDb().rpc("place_order", {
      p_order: {
        idempotency_key: randomUUID(),
        type: "delivery",
        name,
        phone,
        address: "1 Test Lane, Test Town",
        payment_method: "shop",
        lat: NEAR.latitude,
        lng: NEAR.longitude,
      },
      p_lines: [{ type: "dish", id: dish.data!.id, sizeId: null, addonIds: [], qty: 1 }],
      p_staff_id: owner.id,
    });
    if (placed.error) throw new Error(placed.error.message);
    const order = placed.data as unknown as { id: string; order_no: number; total_paise: number };
    const total = `₹${(order.total_paise / 100).toLocaleString("en-IN")}`;

    const road = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await signIn(road, rider);
    const roadErrors = watchForErrors(road);
    await expect(road).toHaveURL(/\/admin\/deliveries$/);
    const delivery = road.locator(`[data-order="${order.order_no}"]`);
    await expect(delivery).toContainText("1 Test Lane, Test Town");
    await expect(delivery).toContainText("1.1 km away");
    await expect(delivery).toContainText(`Collect ${total} in cash.`);
    await expect(delivery.getByRole("link", { name: "Directions" })).toHaveAttribute(
      "href",
      new RegExp(`destination=${NEAR.latitude}`),
    );
    // Nobody has it yet, so the customer is not shown.
    await expect(delivery).not.toContainText(name);
    await expect(delivery.getByRole("link", { name: "Call" })).toHaveCount(0);
    await expect(delivery.getByRole("button")).toHaveCount(0);

    // The counter gives it to this rider; their screen changes by itself.
    const counter = await browser.newPage();
    await signIn(counter, owner);
    const counterErrors = watchForErrors(counter);
    await counter.goto("/admin/orders");
    const card = counter.locator(`[data-order="${order.order_no}"]`);
    await card.getByText("Assign a rider").click();
    await card.getByLabel("Rider with a login").selectOption({ label: rider.name });
    await card.getByRole("button", { name: "Save rider" }).click();
    await expect(card.getByText("Rider saved. It is on their screen now.")).toBeVisible();
    await expect(card).toContainText(`Rider: ${rider.name}`);
    await expect(delivery).toContainText(name, { timeout: 20_000 });
    await expect(delivery.getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:${phone}`);

    await card.getByRole("button", { name: "Start cooking" }).click();
    await card.getByRole("button", { name: "Mark ready" }).click();
    await expect(road.getByTestId("new-orders")).toHaveText("1 to pick up", { timeout: 20_000 });
    const ready = road.getByRole("region", { name: "Ready to pick up" });
    await ready.getByRole("button", { name: "Picked up" }).click();
    const onTheWay = road.getByRole("region", { name: "On the way" });
    // The red alert goes once there is nothing left to fetch.
    await expect(road.getByTestId("new-orders")).toHaveText("Nothing to pick up", { timeout: 20_000 });
    await onTheWay.getByRole("button", { name: `Delivered, ${total} collected` }).click();
    await expect(delivery).toHaveCount(0);
    await expect(road.getByTestId("my-day")).toHaveText(
      `Delivered today: 1. Cash to hand in at the counter: ${total}.`,
    );

    const done = await serviceDb().from("orders").select("status, payment_status").eq("id", order.id).single();
    expect(done.data).toEqual({ status: "completed", payment_status: "paid" });
    const money = await serviceDb().from("payments").select("method, received_by").eq("order_id", order.id);
    expect(money.data).toEqual([{ method: "cash", received_by: rider.id }]);
    expect(roadErrors).toEqual([]);
    expect(counterErrors).toEqual([]);
    await Promise.all([road.close(), counter.close()]);
  } finally {
    await removeOrders(name);
    await removeCustomers([phone]);
    await removeStaff([owner, rider]);
    await restore();
  }
});

test("one discount with a limit, switched on by the owner, or a coupon that saves more", async ({ browser }) => {
  test.setTimeout(150_000);
  const owner = await createTempStaff("owner");
  const name = `E2E discount ${randomUUID().slice(0, 8)}`;
  const [small, big] = [1, 2].map(() => `E2E${randomUUID().slice(0, 8).toUpperCase()}`);
  const restore = await keepSettings(["discount"]);
  const db = serviceDb();
  // With no code to use, checkout asks for none. Any left on are put back.
  const left = await db.from("coupons").update({ is_active: false }).eq("is_active", true).select("id");
  try {
    const admin = await browser.newPage();
    await signIn(admin, owner);
    const adminErrors = watchForErrors(admin);
    await admin.goto("/admin/growth");
    const form = admin.getByRole("form", { name: "Discount", exact: true });
    await form.getByLabel("Discount is on").check();
    await form.getByLabel("Percent off food").fill("10");
    await form.getByLabel("Most taken off in ₹").fill("18");
    await form.getByLabel("Only on bills of at least ₹").fill("150");
    await form.getByRole("button", { name: "Save discount" }).click();
    await expect(form.getByRole("status")).toHaveText("Saved. It is on: 10% off food up to ₹18, on bills of ₹150 or more.");

    const context = await browser.newContext();
    const page = await context.newPage();
    await stubPhotos(page);
    const errors = watchForErrors(page);
    const deal = page.getByRole("region", { name: "Discount" }).filter({ visible: true });
    await page.goto("/");
    await expect(deal).toContainText("10% off food up to ₹18");
    await page.goto("/menu");
    await expect(deal).toContainText("on bills of ₹150 or more");

    const add = (label: string) => page.getByRole("button", { name: label }).filter({ visible: true }).click();
    await add("Half ₹50: Veg Manchow Soup");
    await add("Full ₹90: Veg Hot & Sour Soup");
    await page.getByRole("banner").getByRole("button", { name: /^Order \d+$/ }).click();
    const list = page.getByRole("dialog", { name: "Your order list" });
    // ₹140 is short of the smallest bill.
    await expect(list.getByTestId("order-total")).toHaveText("₹140");
    await expect(list.getByTestId("discount-off")).toHaveCount(0);
    await expect(list).toContainText("Add ₹10 more to get 10% off food");
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await add("Half ₹50: Veg Manchow Soup");
    await page.getByRole("banner").getByRole("button", { name: /^Order \d+$/ }).click();
    // 10% of ₹190 is ₹19, but the limit is ₹18.
    await expect(list.getByTestId("discount-off")).toHaveText("−₹18");
    await expect(list.getByTestId("order-total")).toHaveText("₹172");
    await list.getByRole("link", { name: "Checkout" }).click();
    await expect(page.getByRole("button", { name: "Place order · ₹172" })).toBeVisible();
    await expect(page.getByLabel("Coupon code (optional)")).toHaveCount(0);

    const coupons = await db.from("coupons").insert(
      [
        [small, 500],
        [big, 3000],
      ].map(([code, value]) => ({ code: code as string, kind: "amount", value: value as number, once_per_phone: false })),
    );
    expect(coupons.error).toBeNull();
    await page.reload();
    const box = page.getByLabel("Coupon code (optional)");
    const total = page.getByTestId("order-total").filter({ visible: true });
    await box.fill(small);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("The discount on your bill saves more (₹18), so it is kept and the code is not used.")).toBeVisible();
    await expect(total).toHaveText("₹172");
    await box.fill(big);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("Coupon takes off ₹30 in place of the discount. You pay ₹160.")).toBeVisible();
    await expect(page.getByTestId("discount-off").filter({ visible: true })).toHaveText("−₹30");
    await expect(total).toHaveText("₹160");
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Mobile number").fill(tempPhone().slice(3));
    await page.getByRole("button", { name: "Place order · ₹160" }).click();
    await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
    const web = await db.from("orders").select("subtotal_paise, discount_paise, total_paise, coupon_code").eq("customer_name", name).single();
    expect(web.data).toEqual({ subtotal_paise: 19000, discount_paise: 3000, total_paise: 16000, coupon_code: big });

    await admin.goto("/admin/pos");
    const dish = admin.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" });
    await dish.click();
    await dish.click();
    const bill = admin.getByRole("form", { name: "Bill" });
    await expect(bill.getByTestId("pos-discount")).toHaveText("−₹18");
    await expect(bill.getByTestId("pos-total")).toHaveText("₹162");
    await bill.getByLabel("Coupon code").fill(big);
    await bill.getByRole("button", { name: "Check code" }).click();
    await expect(bill.getByRole("status")).toHaveText("Coupon takes off ₹30 in place of the discount.");
    await expect(bill.getByTestId("pos-total")).toHaveText("₹150");
    await bill.getByLabel("Customer name").fill(`${name} counter`);
    await bill.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(bill.getByRole("status")).toContainText("sent to the kitchen · ₹150");

    await admin.goto("/admin/growth");
    await form.getByLabel("Discount is on").uncheck();
    await form.getByRole("button", { name: "Save discount" }).click();
    await expect(form.getByRole("status")).toHaveText("Saved. The discount is off.");
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
    await expect(deal).toHaveCount(0);

    expect([...errors, ...adminErrors]).toEqual([]);
    await Promise.all([context.close(), admin.context().close()]);
  } finally {
    await removeOrders(name);
    await removeCoupons([small, big]);
    for (const coupon of left.data ?? []) await db.from("coupons").update({ is_active: true }).eq("id", coupon.id);
    await removeStaff([owner]);
    await restore();
  }
});

// Runs alone: it changes what an app order is worked out with.
test("the owner gives a delivery app's share, and the counter works with it", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const restore = await keepSettings(["app_rates"]);
  try {
    await stubPhotos(page);
    const errors = watchForErrors(page);
    await signIn(page, owner);
    await page.goto("/admin/settings");
    const form = page.getByRole("form", { name: "Delivery app rates" });
    await expect(form.getByLabel("Swiggy commission %")).toHaveValue("26");
    await expect(form.getByLabel("Toing payment fee %")).toHaveValue("2");
    await expect(form.getByLabel("Zomato commission %")).toHaveValue("");

    await form.getByLabel("Zomato commission %").fill("120");
    await form.getByRole("button", { name: "Save app rates" }).click();
    await expect(form.getByRole("alert")).toContainText("Zomato commission");
    await form.getByLabel("Zomato commission %").fill("20");
    await form.getByLabel("Zomato counts it on").selectOption("order");
    await form.getByRole("button", { name: "Save app rates" }).click();
    await expect(form.getByRole("status")).toContainText("Saved.");
    const saved = await serviceDb().from("settings").select("value").eq("key", "app_rates").single();
    expect(saved.data!.value).toMatchObject({ zomato: { commission: 2000, on: "order", payment_fee: 0 } });

    await page.goto("/admin/pos");
    const bill = page.getByRole("form", { name: "Bill" });
    await page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" }).click();
    await bill.getByText("Zomato", { exact: true }).click();
    await bill.getByLabel(/^Order value in Zomato/).fill("105");
    await expect(bill.getByRole("region", { name: "What Zomato pays" })).toContainText("₹75.12");
    expect(errors).toEqual([]);
  } finally {
    await restore();
    await removeStaff([owner]);
  }
});
