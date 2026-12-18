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
  for (const path of ["/admin", "/admin/menu", "/admin/staff", "/admin/website", "/admin/kitchen", "/admin/orders", "/admin/pos", "/admin/tables", "/admin/bookings", "/admin/reports", "/admin/reports/export", "/admin/inventory", "/admin/expenses", "/admin/growth", "/admin/attendance"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test("wrong passwords are refused, and repeated guessing is stopped", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(`nobody-${randomUUID()}@foodcode.test`);
  await page.getByLabel("Password").fill("not the password");
  const button = page.getByRole("button", { name: "Sign in" });
  const alert = page.locator("form").getByRole("alert");

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const answered = page.waitForResponse((r) => r.request().method() === "POST");
    await button.click();
    await answered;
    await expect(alert).toHaveText("Wrong email or password.");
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
    await expect(nav.getByRole("link")).toHaveText(["Kitchen", "Attendance"]);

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
      "/admin/reports",
      "/admin/inventory",
      "/admin/expenses",
      "/admin/growth",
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
    await expect(visible("Email")).toHaveValue("");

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
