/**
 * Kitchen tickets that print by themselves, and the counter that keeps working without
 * internet. No real printer is used: a fake serial port keeps the bytes it is given, and a
 * small TCP server plays the network printer.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import net from "node:net";
import { promisify } from "node:util";

import { expect, test, type Page } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  keepSettings,
  removeCoupons,
  removeDishes,
  removeOrders,
  removeStaff,
  serviceDb,
} from "../../../backend/tests/support";
import { signIn } from "./helpers";

// A printer takes the next ticket in line, whoever's it is, so two printing tests side by side
// would steal each other's tickets. They go one after another.
test.describe.configure({ mode: "serial" });

const run = promisify(execFile);
const tag = () => randomUUID().slice(0, 8);
/** Letters only, so a dish name comes out of the printer just as it went in. */
const letters = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");

/**
 * Gives this page a printer. "serial" is a fake port that keeps every write; "window" lets
 * the hidden print page be seen. What was printed is kept in sessionStorage, so it
 * survives a reload.
 */
async function givePrinter(page: Page, method: "serial" | "window" = "serial") {
  await page.addInitScript((how) => {
    localStorage.setItem("fc-printer", JSON.stringify({ method: how, auto: true, baud: 9600, remembered: "" }));
    const add = (text: string) => sessionStorage.setItem("test-printed", `${sessionStorage.getItem("test-printed") ?? ""}${text}\n=====\n`);
    if (how === "serial") {
      const port = {
        getInfo: () => ({ usbVendorId: 1, usbProductId: 2 }),
        open: async () => undefined,
        close: async () => undefined,
        writable: {
          getWriter: () => ({
            write: async (data: Uint8Array) => add(Array.from(data, (byte) => String.fromCharCode(byte)).join("")),
            releaseLock: () => undefined,
          }),
        },
      };
      Object.defineProperty(navigator, "serial", {
        configurable: true,
        value: { getPorts: async () => [port], requestPort: async () => port },
      });
    } else {
      new MutationObserver(() => {
        for (const frame of document.querySelectorAll("iframe[srcdoc]")) {
          const html = frame.getAttribute("srcdoc") ?? "";
          if (!(sessionStorage.getItem("test-printed") ?? "").includes(html)) add(html);
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["srcdoc"] });
    }
  }, method);
}

const printed = (page: Page) => page.evaluate(() => sessionStorage.getItem("test-printed") ?? "");
/** The pieces that went to the printer, one for each ticket. */
const slips = async (page: Page, number: string | number) =>
  (await printed(page)).split("\n=====\n").filter((piece) => new RegExp(`KOT #${number}(?!\\d)`).test(piece));

async function dishNamed(price = 32000) {
  const dish = await createTempDish(price);
  const name = `Quasar Kebab ${letters(5)}`;
  await serviceDb().from("menu_items").update({ name }).eq("id", dish.id);
  return { id: dish.id, name };
}

async function addToBill(page: Page, name: string, price: string) {
  await page.goto("/admin/pos");
  await page.getByRole("button", { name: `${name}, ${price}` }).click();
}

test("a counter order prints its kitchen ticket by itself, once, with no prices", async ({ page }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const dish = await dishNamed();
  const guest = `E2E print ${tag()}`;
  try {
    await givePrinter(page);
    await signIn(page, owner);
    await addToBill(page, dish.name, "₹320");
    await page.getByLabel("Customer name").fill(guest);
    await page.getByLabel("Note for the kitchen").fill("less spicy");
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = await page.getByText(/Order #\d+ sent to the kitchen/).textContent();
    const number = /#(\d+)/.exec(sent ?? "")![1];

    await expect.poll(async () => (await slips(page, number)).length, { timeout: 20_000 }).toBe(1);
    const [slip] = await slips(page, number);
    expect(slip.toLowerCase()).toContain(dish.name.toLowerCase());
    expect(slip).toContain("less spicy");
    expect(slip).not.toMatch(/320|Rs|₹/);
    // It is cut off the roll at the end.
    expect(slip).toContain("\x1dV");

    const order = await serviceDb().from("orders").select("id").eq("customer_name", guest).single();
    await expect
      .poll(async () => (await serviceDb().from("kot_prints").select("printed_at").eq("order_id", order.data!.id).maybeSingle()).data?.printed_at ?? null)
      .not.toBeNull();

    // The next rounds do not print it again.
    await page.waitForTimeout(9000);
    expect(await slips(page, number)).toHaveLength(1);
    await expect(page.getByRole("link", { name: /Printer is on/ })).toBeVisible();
  } finally {
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});

test("the print window way prints the same ticket, and a device with no printer prints nothing", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const dish = await dishNamed();
  const guest = `E2E window ${tag()}`;
  try {
    await givePrinter(page, "window");
    await signIn(page, owner);
    await addToBill(page, dish.name, "₹320");
    await page.getByLabel("Customer name").fill(guest);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = await page.getByText(/Order #\d+ sent to the kitchen/).textContent();
    const number = /#(\d+)/.exec(sent ?? "")![1];
    await expect.poll(async () => (await slips(page, number)).length, { timeout: 20_000 }).toBeGreaterThan(0);
    expect((await slips(page, number))[0]).toContain(dish.name);
  } finally {
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }

  // Another computer with no printer set up shows no printer button and takes nothing.
  const other = await createTempStaff("cashier");
  const context = await browser.newContext();
  const plain = await context.newPage();
  try {
    await signIn(plain, other);
    await plain.waitForTimeout(1000);
    await expect(plain.getByRole("link", { name: /Printer is on|Printer problem/ })).toHaveCount(0);
  } finally {
    await context.close();
    await removeStaff([other]);
  }
});

test("the Printer screen: choose a printer, connect, print a test ticket; only the owner sees the network card", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const cashier = await createTempStaff("cashier");
  try {
    // A fake port, but no choice made yet.
    await page.addInitScript(() => {
      const add = (text: string) => sessionStorage.setItem("test-printed", `${sessionStorage.getItem("test-printed") ?? ""}${text}\n=====\n`);
      const port = {
        getInfo: () => ({ usbVendorId: 1, usbProductId: 2 }),
        open: async () => undefined,
        close: async () => undefined,
        writable: {
          getWriter: () => ({
            write: async (data: Uint8Array) => add(Array.from(data, (byte) => String.fromCharCode(byte)).join("")),
            releaseLock: () => undefined,
          }),
        },
      };
      Object.defineProperty(navigator, "serial", { configurable: true, value: { getPorts: async () => [], requestPort: async () => port } });
    });
    await signIn(page, owner);
    await page.goto("/admin/printer");
    await expect(page.getByRole("heading", { level: 1, name: "Printer" })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Does not print/ })).toBeChecked();
    await expect(page.getByRole("button", { name: "Print a test ticket" })).toHaveCount(0);

    await page.getByRole("radio", { name: /Serial printer/ }).check();
    await page.getByRole("button", { name: "Connect the printer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Connected to Serial printer." })).toBeVisible();
    await page.getByRole("button", { name: "Print a test ticket" }).click();
    await expect(page.getByText("A test ticket was sent to the printer.")).toBeVisible();
    expect(await printed(page)).toContain("Printer test");

    // Choosing automatic printing is kept for this device.
    await page.getByLabel("Print the kitchen ticket of every accepted order on this device").check();
    await page.reload();
    await expect(page.getByRole("radio", { name: /Serial printer/ })).toBeChecked();
    await expect(page.getByLabel("Print the kitchen ticket of every accepted order on this device")).toBeChecked();

    await expect(page.getByText("Network (Wi-Fi or cable) printer")).toBeVisible();

    const context = await browser.newContext();
    const staff = await context.newPage();
    await signIn(staff, cashier);
    await staff.goto("/admin/printer");
    await expect(staff.getByRole("heading", { level: 1, name: "Printer" })).toBeVisible();
    await expect(staff.getByText("Network (Wi-Fi or cable) printer")).toHaveCount(0);
    await context.close();
  } finally {
    await removeStaff([owner, cashier]);
  }
});

test("the helper program prints to a network printer, and a wrong key gets nothing", async ({ page, request }) => {
  test.setTimeout(120_000);
  const restore = await keepSettings(["printer_agent_key_hash"]);
  const owner = await createTempStaff("owner");
  const dish = await dishNamed();
  const guest = `E2E helper ${tag()}`;
  // The printer: takes whatever arrives, and keeps it.
  const received: Buffer[] = [];
  const printer = net.createServer((socket) => socket.on("data", (data) => received.push(data)));
  await new Promise<void>((resolve) => printer.listen(0, "127.0.0.1", resolve));
  const { port } = printer.address() as net.AddressInfo;
  const script = `${process.cwd()}/public/foodcode-printer.mjs`;
  const site = "http://127.0.0.1:3100";
  try {
    // No key yet: the website says no. The helper itself, and the Counter's service worker, can be downloaded.
    expect((await request.get("/api/printer/jobs")).status()).toBe(401);
    expect(await (await request.get("/foodcode-printer.mjs")).text()).toContain("FOOD CODE printer helper");
    const worker = await request.get("/foodcode-sw.js");
    expect(worker.headers()["content-type"]).toContain("javascript");

    await signIn(page, owner);
    await page.goto("/admin/printer");
    await page.getByRole("button", { name: "Make a key" }).click();
    const key = (await page.getByTestId("agent-key").textContent())!.trim();
    expect(key).toMatch(/^fcp_[0-9a-f]{48}$/);
    await expect(page.getByText(`--key ${key}`)).toBeVisible();

    await addToBill(page, dish.name, "₹320");
    await page.getByLabel("Customer name").fill(guest);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = await page.getByText(/Order #\d+ sent to the kitchen/).textContent();
    const number = /#(\d+)/.exec(sent ?? "")![1];

    // A wrong key is turned away and nothing is printed.
    const wrong = await run("node", [script, "--site", site, "--key", `fcp_${"0".repeat(48)}`, "--printer", `127.0.0.1:${port}`, "--once"]).catch((error) => error);
    expect(wrong.code).toBe(1);
    expect(String(wrong.stderr)).toMatch(/refused the key/);
    expect(received).toHaveLength(0);

    // The right key prints the ticket, and marks it done.
    const good = await run("node", [script, "--site", site, "--key", key, "--printer", `127.0.0.1:${port}`, "--once"]);
    expect(good.stdout).toMatch(new RegExp(`Printed KOT #${number}`));
    const bytes = Buffer.concat(received).toString("latin1");
    expect(bytes).toContain(`KOT #${number}`);
    expect(bytes.toLowerCase()).toContain(dish.name.toLowerCase());
    expect(bytes).not.toMatch(/320|Rs|₹/);
    const order = await serviceDb().from("orders").select("id").eq("customer_name", guest).single();
    const row = await serviceDb().from("kot_prints").select("printed_at").eq("order_id", order.data!.id).single();
    expect(row.data!.printed_at).not.toBeNull();

    // A second look finds nothing new for this order.
    received.length = 0;
    await run("node", [script, "--site", site, "--key", key, "--printer", `127.0.0.1:${port}`, "--once"]);
    expect(Buffer.concat(received).toString("latin1")).not.toContain(`KOT #${number}`);

    // Turned off: the key no longer works.
    await page.goto("/admin/printer");
    await expect(page.getByText("A key is set.")).toBeVisible();
    await page.getByRole("button", { name: "Turn it off" }).click();
    await expect(page.getByText("No key yet")).toBeVisible();
    const stale = await run("node", [script, "--site", site, "--key", key, "--printer", `127.0.0.1:${port}`, "--once"]).catch((error) => error);
    expect(stale.code).toBe(1);
  } finally {
    printer.close();
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
    await restore();
  }
});

test("without internet the counter keeps taking orders, prints the slip here, and sends them when the internet is back", async ({ page, context }) => {
  test.setTimeout(150_000);
  const cashier = await createTempStaff("cashier");
  const dish = await dishNamed();
  const guest = `E2E offline ${tag()}`;
  try {
    await givePrinter(page);
    await signIn(page, cashier);
    await page.goto("/admin/pos");
    await expect(page.getByRole("heading", { level: 1, name: "Counter order" })).toBeVisible();
    // The screen is kept ready for the day the internet drops.
    await expect
      .poll(() => page.evaluate(async () => (await (await caches.open("fc-offline-v1")).keys()).map((r) => new URL(r.url).pathname)), { timeout: 30_000 })
      .toContain("/admin/pos");

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Counter order" })).toBeVisible();
    await expect(page.getByText(/No internet\. Counter orders are saved/)).toBeVisible();

    await page.getByRole("button", { name: `${dish.name}, ₹320` }).click();
    await page.getByLabel("Customer name").fill(guest);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/No internet\. Saved as OFF-\d+ · ₹320\. Slip printed\./)).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fc-offline-orders") ?? "{}").orders as { number: string; kotPrinted: boolean }[]);
    expect(saved).toHaveLength(1);
    expect(saved[0].kotPrinted).toBe(true);
    const offNumber = saved[0].number;
    // The slip came out here, with the temporary number.
    expect(await slips(page, offNumber)).toHaveLength(1);
    await expect(page.getByRole("region", { name: "Orders saved without internet" })).toContainText(offNumber);
    // The bill is clear, ready for the next customer.
    await expect(page.getByTestId("pos-total")).toHaveText("₹0");
    expect((await serviceDb().from("orders").select("id").eq("customer_name", guest)).data).toHaveLength(0);

    // The internet is back: it is sent by itself, with a note of where it came from.
    await context.setOffline(false);
    await expect
      .poll(async () => (await serviceDb().from("orders").select("id, note, status").eq("customer_name", guest)).data?.length ?? 0, { timeout: 40_000 })
      .toBe(1);
    const order = (await serviceDb().from("orders").select("id, note, order_no, status").eq("customer_name", guest).single()).data!;
    expect(order.note).toContain(`Taken offline as ${offNumber}, slip already printed`);
    await expect(page.getByText(new RegExp(`${offNumber} is now order #${order.order_no}`))).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/saved on this device/)).toHaveCount(0);

    // Its slip is marked printed: the printer here does not print it a second time.
    const row = await serviceDb().from("kot_prints").select("printed_at").eq("order_id", order.id).maybeSingle();
    expect(row.data?.printed_at).toBeTruthy();
    await page.waitForTimeout(9000);
    expect(await slips(page, order.order_no)).toHaveLength(0);
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await expect(page.getByRole("region", { name: "Orders saved without internet" })).toHaveCount(0);
  } finally {
    await context.setOffline(false);
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([cashier]);
  }
});

test("when the website cannot be reached, a refused order is set aside for a person, and a coupon is not saved", async ({ page }) => {
  test.setTimeout(150_000);
  const cashier = await createTempStaff("cashier");
  const dish = await dishNamed();
  const guest = `E2E refused ${tag()}`;
  try {
    await signIn(page, cashier);
    await page.goto("/admin/pos");

    // The browser thinks it is online, but the website does not answer.
    await page.route("**/admin/pos", (route) => (route.request().method() === "POST" ? route.abort("failed") : route.continue()));
    await page.getByRole("button", { name: `${dish.name}, ₹320` }).click();
    await page.getByLabel("Customer name").fill(guest);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/The website did not answer\. Saved as OFF-\d+ · ₹320\. No slip came out, so tell the kitchen yourself\./)).toBeVisible();
    await expect(page.getByText(/1 order is saved on this device/)).toBeVisible();

    // The dish sells out meanwhile: the website refuses it, and it waits for a person.
    await serviceDb().from("menu_items").update({ is_sold_out: true }).eq("id", dish.id);
    await page.unroute("**/admin/pos");
    await expect(page.getByText(/Not taken: .*sold out/)).toBeVisible({ timeout: 40_000 });
    expect((await serviceDb().from("orders").select("id").eq("customer_name", guest)).data).toHaveLength(0);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    // It can be taken again once the dish is back, with the same key, so it cannot double.
    await serviceDb().from("menu_items").update({ is_sold_out: false }).eq("id", dish.id);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(async () => (await serviceDb().from("orders").select("id").eq("customer_name", guest)).data?.length ?? 0, { timeout: 40_000 }).toBe(1);
    await expect(page.getByText(/is now order #/)).toBeVisible({ timeout: 20_000 });

    // A second one is deleted by hand.
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await page.route("**/admin/pos", (route) => (route.request().method() === "POST" ? route.abort("failed") : route.continue()));
    await page.getByRole("button", { name: `${dish.name}, ₹320` }).click();
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/1 order is saved on this device/)).toBeVisible();
    await serviceDb().from("menu_items").update({ is_sold_out: true }).eq("id", dish.id);
    await page.unroute("**/admin/pos");
    await expect(page.getByRole("button", { name: "Delete" })).toBeVisible({ timeout: 40_000 });
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("region", { name: "Orders saved without internet" })).toHaveCount(0);
  } finally {
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([cashier]);
  }
});

test("without internet a coupon order is not saved, and the bill stays", async ({ page, context }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const dish = await dishNamed();
  const code = `OFF${tag().toUpperCase()}`;
  try {
    expect((await serviceDb().from("coupons").insert({ code, kind: "amount", value: 500, once_per_phone: false })).error).toBeNull();
    await signIn(page, owner);
    await page.goto("/admin/pos");
    await page.getByRole("button", { name: `${dish.name}, ₹320` }).click();
    await page.getByLabel("Coupon code").fill(code);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/coupons and points need it/)).toBeVisible();
    // Nothing was saved, and the bill is still there to be changed.
    await expect(page.getByTestId("pos-total")).toHaveText("₹320");
    expect(await page.evaluate(() => localStorage.getItem("fc-offline-orders"))).toBeNull();
    await page.getByLabel("Customer name").fill("E2E coupon offline");
    await page.getByLabel("Coupon code").fill("");
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/Saved as OFF-1/)).toBeVisible();
    // Leave nothing behind to be sent when the internet comes back.
    await page.evaluate(() => localStorage.removeItem("fc-offline-orders"));
  } finally {
    await context.setOffline(false);
    await removeCoupons([code]);
    await removeOrders("zz-none");
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});
