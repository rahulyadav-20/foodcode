import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  dishPrice,
  removeDishes,
  removeStaff,
  serviceDb,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn } from "./helpers";

test("signed-out visitors are sent to the login screen", async ({ page }) => {
  for (const path of ["/admin", "/admin/menu", "/admin/staff", "/admin/website", "/admin/kitchen", "/admin/orders", "/admin/pos", "/admin/tables", "/admin/bookings", "/admin/customers", "/admin/data", "/admin/data/query", "/admin/reports", "/admin/reports/export", "/admin/inventory", "/admin/expenses", "/admin/growth", "/admin/growth/campaigns", "/admin/google", "/admin/menu/import", "/admin/closing", "/admin/printer", "/admin/settings", "/admin/attendance"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test("wrong passwords are refused, and repeated guessing is stopped", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Gmail or mobile number").fill(`nobody-${randomUUID()}@foodcode.test`);
  await page.getByLabel("Password").fill("not the password");
  const button = page.getByRole("button", { name: "Sign in" });
  const alert = page.locator("form").getByRole("alert");

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const answered = page.waitForResponse((r) => r.request().method() === "POST");
    await button.click();
    await answered;
    await expect(alert).toHaveText("Wrong login or password.");
  }
  await button.click();
  await expect(alert).toContainText("Too many attempts");
});

test.describe("kitchen role", () => {
  let owner: TempStaff;
  let kitchen: TempStaff;
  let dish: { id: string; name: string };

  test.beforeAll(async () => {
    [owner, kitchen] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen")]);
    dish = await createTempDish();
  });
  test.afterAll(async () => {
    await removeDishes([dish.id]);
    await removeStaff([kitchen, owner]);
  });

  test("cannot open menu management", async ({ page }) => {
    await signIn(page, kitchen);
    await expect(page).toHaveURL(/\/admin\/kitchen$/);
    const nav = page.getByRole("navigation", { name: "Admin" });
    await expect(nav.getByRole("link")).toHaveText(["Kitchen", "Settings", "Attendance"]);

    for (const path of [
      "/admin/menu",
      "/admin/menu/new",
      `/admin/menu/${dish.id}`,
      "/admin/categories",
      "/admin/feasts",
      "/admin/staff",
      "/admin/orders",
      "/admin/pos",
      "/admin/tables",
      "/admin/bookings",
      "/admin/customers",
      "/admin/data",
      "/admin/data/orders",
      "/admin/data/query",
      "/admin/reports",
      "/admin/inventory",
      "/admin/expenses",
      "/admin/growth",
      "/admin/growth/campaigns",
      "/admin/google",
      "/admin/menu/import",
      "/admin/closing",
      "/admin/settings",
    ]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/admin\/no-access$/);
    }

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/kitchen$/);
    await expect(page.getByText("₹")).toHaveCount(0);
  });

  test("cannot call menu management on the server", async ({ browser }) => {
    const ownerContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto(`/admin/menu/${dish.id}`);

    // Capture the exact request the owner's "Save dish" button sends.
    await ownerPage.getByLabel("Price (₹)", { exact: true }).fill("321");
    const sent = ownerPage.waitForRequest(
      (r) => r.method() === "POST" && "next-action" in r.headers(),
    );
    await ownerPage.getByRole("button", { name: "Save dish" }).click();
    const request = await sent;
    await expect(ownerPage.getByText("Saved.")).toBeVisible();

    const headers = {
      "next-action": request.headers()["next-action"],
      "content-type": request.headers()["content-type"],
      accept: "text/x-component",
    };
    const body = request.postDataBuffer()!.toString("utf8");
    const withPrice = (rupees: string) => {
      const changed = body.replace("\r\n321\r\n", `\r\n${rupees}\r\n`);
      expect(changed).not.toBe(body);
      return Buffer.from(changed);
    };

    // Control: replayed by the owner, this request really does change the price.
    await ownerContext.request.post(request.url(), { headers, data: withPrice("333") });
    expect(await dishPrice(dish.id)).toBe(33300);

    // The same request with a kitchen login is refused.
    const kitchenContext = await browser.newContext();
    const kitchenPage = await kitchenContext.newPage();
    await signIn(kitchenPage, kitchen);
    const response = await kitchenContext.request.post(request.url(), {
      headers,
      data: withPrice("1"),
    });
    expect(await response.text()).toContain("You do not have permission");
    expect(await dishPrice(dish.id)).toBe(33300);

    // And with no login at all.
    const anonymous = await browser.newContext();
    await anonymous.request.post(request.url(), {
      headers,
      data: withPrice("2"),
      maxRedirects: 0,
    });
    expect(await dishPrice(dish.id)).toBe(33300);

    await Promise.all([ownerContext.close(), kitchenContext.close(), anonymous.close()]);
  });
});

test("nothing typed is left behind after signing out or leaving a form", async ({ page }) => {
  const owner = await createTempStaff("owner");
  try {
    await signIn(page, owner);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    const visible = (label: string) => page.getByLabel(label).filter({ visible: true });
    await expect(visible("Password")).toHaveValue("");
    await expect(visible("Gmail or mobile number")).toHaveValue("");

    // An unsaved price must not look saved on returning to the dish.
    await signIn(page, owner);
    await page.getByRole("link", { name: "Dishes" }).click();
    const edit = page.getByRole("link", { name: "Edit Chicken Lollipop" });
    await edit.click();
    const price = page.getByLabel("Price (₹)", { exact: true }).filter({ visible: true });
    const saved = await price.inputValue();
    await price.fill("999");
    await page.getByRole("link", { name: "← All dishes" }).click();
    await edit.click();
    await expect(price).toHaveValue(saved);
  } finally {
    await removeStaff([owner]);
  }
});

test("a turned-off account is put out at once", async ({ page }) => {
  const cashier = await createTempStaff("cashier");
  try {
    await signIn(page, cashier);
    await serviceDb().from("staff").update({ is_active: false }).eq("id", cashier.id);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  } finally {
    await removeStaff([cashier]);
  }
});

const SCREENS: Record<string, [path: string, heading: string]> = {
  Overview: ["/admin", "Overview"],
  Orders: ["/admin/orders", "Orders"],
  Counter: ["/admin/pos", "Counter order"],
  Kitchen: ["/admin/kitchen", "Kitchen"],
  Deliveries: ["/admin/deliveries", "Deliveries"],
  Bookings: ["/admin/bookings", "Bookings"],
  Customers: ["/admin/customers", "Customers"],
  Closing: ["/admin/closing", "Day closing"],
  Printer: ["/admin/printer", "Printer"],
  Dishes: ["/admin/menu", "Dishes"],
  Categories: ["/admin/categories", "Categories"],
  Feasts: ["/admin/feasts", "Feasts"],
  Inventory: ["/admin/inventory", "Inventory"],
  Reports: ["/admin/reports", "Reports"],
  Expenses: ["/admin/expenses", "Expenses"],
  Discounts: ["/admin/growth", "Discount, coupons and points"],
  Google: ["/admin/google", "Google"],
  Website: ["/admin/website", "Website"],
  Tables: ["/admin/tables", "Tables"],
  Settings: ["/admin/settings", "Settings"],
  Database: ["/admin/data", "Database"],
  Attendance: ["/admin/attendance", "Attendance"],
  Staff: ["/admin/staff", "Staff"],
};
const EVERYTHING = Object.keys(SCREENS);

/** These are tabs inside Settings, not menu entries of their own. */
const IN_SETTINGS = ["Printer", "Website", "Tables"];
const notTabs = (screens: string[]) => screens.filter((label) => !IN_SETTINGS.includes(label));

/**
 * Who sees what. "opens" are the screens, in the order of SCREENS; "menu" is what the menu lists.
 * Settings is in the menu for anyone who may open one of its tabs, and leads to the first.
 */
const ACCESS = {
  owner: { opens: EVERYTHING, menu: notTabs(EVERYTHING) },
  manager: {
    opens: EVERYTHING.filter((label) => label !== "Staff" && label !== "Database"),
    menu: notTabs(EVERYTHING.filter((label) => label !== "Staff" && label !== "Database")),
  },
  cashier: {
    opens: ["Overview", "Orders", "Counter", "Bookings", "Customers", "Closing", "Printer", "Attendance"],
    menu: ["Overview", "Orders", "Counter", "Bookings", "Customers", "Closing", "Settings", "Attendance"],
  },
  kitchen: { opens: ["Kitchen", "Printer", "Attendance"], menu: ["Kitchen", "Settings", "Attendance"] },
  store_keeper: { opens: ["Inventory", "Attendance"], menu: ["Inventory", "Attendance"] },
  rider: { opens: ["Deliveries", "Attendance"], menu: ["Deliveries", "Attendance"] },
} as const;

for (const [role, { opens: allowed, menu }] of Object.entries(ACCESS)) {
  test(`${role}: the menu lists exactly the screens that open`, async ({ page }) => {
    test.setTimeout(90_000);
    const member = await createTempStaff(role as keyof typeof ACCESS);
    try {
      await signIn(page, member);
      await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveText([...menu]);
      for (const [label, [path, heading]] of Object.entries(SCREENS)) {
        await page.goto(path);
        if ((allowed as readonly string[]).includes(label)) {
          await expect(page.getByRole("heading", { level: 1, name: heading }), label).toBeVisible();
          await expect(page, label).toHaveURL(new RegExp(`${path}$`));
        } else if (label === "Overview") {
          // It leads to the role's own first screen.
          await expect(page, label).toHaveURL(new RegExp(`${SCREENS[allowed[0]][0]}$`));
        } else {
          await expect(page, label).toHaveURL(/\/admin\/no-access$/);
        }
      }
    } finally {
      await removeStaff([member]);
    }
  });
}

test("on a phone the daily screens are in a row and the rest are under More", async ({ page }) => {
  const owner = await createTempStaff("owner");
  try {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, owner);
    const nav = page.getByRole("navigation", { name: "Admin" });
    await expect(nav.getByRole("link")).toHaveText(["Overview", "Orders", "Counter", "Kitchen"]);
    // Nothing in the row is cut off.
    for (const link of await nav.getByRole("link").all()) {
      expect(await link.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    }
    const more = nav.getByRole("button", { name: "More" });
    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("list", { name: "Daily work" }).getByRole("link")).toHaveText([
      "Deliveries",
      "Bookings",
      "Customers",
      "Closing",
    ]);
    await expect(nav.getByRole("list", { name: "Setup" }).getByRole("link")).toHaveText(["Settings", "Database"]);
    await nav.getByRole("link", { name: "Reports" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "false");
  } finally {
    await removeStaff([owner]);
  }
});

test("Settings holds the printer, the website and the tables as tabs, and stays marked on each", async ({ page, browser }) => {
  const [owner, kitchen] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen")]);
  try {
    await signIn(page, owner);
    const nav = page.getByRole("navigation", { name: "Admin" });
    const settings = nav.getByRole("link", { name: "Settings" });
    await expect(settings).toHaveAttribute("href", "/admin/settings");
    // They are no longer in the menu on their own.
    for (const name of ["Printer", "Website", "Tables"]) await expect(nav.getByRole("link", { name })).toHaveCount(0);

    await settings.click();
    const tabs = page.getByRole("navigation", { name: "Settings", exact: true });
    await expect(tabs.getByRole("link")).toHaveText(["General", "Printer", "Website", "Tables"]);
    for (const [tab, heading] of [
      ["Printer", "Printer"],
      ["Website", "Website"],
      ["Tables", "Tables"],
      ["General", "Settings"],
    ]) {
      await tabs.getByRole("link", { name: tab }).click();
      await expect(page.getByRole("heading", { level: 1, name: heading }), tab).toBeVisible();
      await expect(tabs.getByRole("link", { name: tab }), tab).toHaveAttribute("aria-current", "page");
      await expect(settings, tab).toHaveAttribute("aria-current", "page");
    }

    // The kitchen may open only the printer, so Settings leads straight there, with no tabs to switch.
    const context = await browser.newContext();
    try {
      const cook = await context.newPage();
      await signIn(cook, kitchen);
      await cook.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings" }).click();
      await expect(cook).toHaveURL(/\/admin\/printer$/);
      await expect(cook.getByRole("heading", { level: 1, name: "Printer" })).toBeVisible();
      await expect(cook.getByRole("navigation", { name: "Settings", exact: true })).toHaveCount(0);
    } finally {
      await context.close();
    }
  } finally {
    await removeStaff([kitchen, owner]);
  }
});
