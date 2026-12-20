/** Small things that make the screens quicker to use. */
import { expect, test } from "@playwright/test";

import { createTempStaff, createWebOrder, removeOrders, removeStaff, serviceDb } from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

const PHONE = { width: 360, height: 740 };

test("a customer on a small phone can order from the first screen, with both sizes side by side", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await stubPhotos(page);
  await page.goto("/");
  const order = page.getByRole("link", { name: "Order now" });
  await expect(order).toBeInViewport();
  await order.click();
  await expect(page).toHaveURL(/\/menu$/);

  // Three-figure prices are the widest.
  for (const dish of ["Veg Crispy", "Chicken Clear Soup", "Veg Manchurian Dry"]) {
    const sizes = page.getByRole("article", { name: dish }).getByRole("button");
    const [half, full] = [await sizes.nth(0).boundingBox(), await sizes.nth(1).boundingBox()];
    expect(full!.y, dish).toBe(half!.y);
  }
});

test("the owner sees today's sales first and finds a dish by searching", async ({ page }) => {
  const owner = await createTempStaff("owner");
  try {
    await signIn(page, owner);
    await expect(page.locator('[data-figure="Today’s sales"]')).toContainText("₹");

    await page.goto("/admin/menu");
    const search = page.getByRole("searchbox", { name: "Search dishes" });
    await search.fill("lollipop");
    await expect(page.getByRole("link", { name: "Edit Chicken Lollipop" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit Veg Manchow Soup" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "Veg Soup", exact: true })).toHaveCount(0);
    await search.fill("zzzz");
    await expect(page.getByText("Nothing matches “zzzz”.")).toBeVisible();
    await search.fill("");
    await expect(page.getByRole("link", { name: "Edit Veg Manchow Soup" })).toBeVisible();
  } finally {
    await removeStaff([owner]);
  }
});

test("a cashier is not shown the day's sales, and the POS total stays in reach on a phone", async ({ page }) => {
  const cashier = await createTempStaff("cashier");
  const unnamed = `E2E unnamed ${Math.random().toString(36).slice(2, 8)}`;
  try {
    await page.setViewportSize(PHONE);
    await signIn(page, cashier);
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
    await expect(page.locator('[data-figure="Today’s sales"]')).toHaveCount(0);

    await page.goto("/admin/pos");
    await page.getByRole("button", { name: "Full Veg Manchow Soup, ₹90" }).click();
    const bar = page.getByRole("button", { name: /1 item · ₹90.*See the bill/ });
    await expect(bar).toBeInViewport();
    await bar.click();
    await expect(page.getByLabel("Customer name (optional)")).toBeInViewport();

    // A walk-in need not give a name.
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = page.getByRole("status").filter({ hasText: /Order #\d+ sent to the kitchen/ });
    await expect(sent).toBeInViewport();
    const order = Number((await sent.textContent())!.match(/#(\d+)/)![1]);
    // Given a name now only so that it can be taken away again.
    await serviceDb().from("orders").update({ customer_name: unnamed }).eq("order_no", order);
  } finally {
    await removeOrders(unnamed);
    await removeStaff([cashier]);
  }
});

test("an order moves from New to Cooking to Ready", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const name = `E2E columns ${Math.random().toString(36).slice(2, 8)}`;
  try {
    const order = await createWebOrder(name);
    const { data } = await serviceDb().from("orders").select("order_no").eq("id", order.id).single();
    await signIn(page, owner);
    await page.goto("/admin/orders");
    const inColumn = (title: string) => page.getByRole("region", { name: title }).locator(`[data-order="${data!.order_no}"]`);
    await inColumn("New").getByRole("button", { name: "Accept" }).click();
    await inColumn("Cooking").getByRole("button", { name: "Start cooking" }).click();
    await inColumn("Cooking").getByRole("button", { name: "Mark ready" }).click();
    await expect(inColumn("Ready")).toBeVisible();
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});

test("staff can have a white or a dark screen, whatever the computer is set to", async ({ page }) => {
  const owner = await createTempStaff("owner");
  try {
    await page.emulateMedia({ colorScheme: "dark" });
    await signIn(page, owner);
    const errors = watchForErrors(page);
    // The sign-in screen stays loaded, out of sight, behind this one.
    const paper = () => page.locator(".admin-shell:visible").evaluate((shell) => getComputedStyle(shell).backgroundColor);
    const [white, dark] = ["rgb(255, 255, 255)", "rgb(14, 19, 28)"];
    expect(await paper()).toBe(dark);

    await page.getByRole("button", { name: "White screen" }).click();
    expect(await paper()).toBe(white);
    // Kept on this device.
    await page.reload();
    await expect(page.getByRole("button", { name: "Dark screen" })).toBeVisible();
    expect(await paper()).toBe(white);

    // And the other way round, on a computer set to light.
    await page.emulateMedia({ colorScheme: "light" });
    await page.getByRole("button", { name: "Dark screen" }).click();
    expect(await paper()).toBe(dark);
    expect(errors).toEqual([]);
  } finally {
    await removeStaff([owner]);
  }
});

test("on a phone, what matters is on the first screen", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await stubPhotos(page);
  const owner = await createTempStaff("owner");
  const name = `E2E phone ${Math.random().toString(36).slice(2, 8)}`;
  try {
    // Two dishes can be ordered from the menu before anything is scrolled.
    await page.goto("/menu");
    const prices = page.getByRole("button", { name: /^Half / });
    await expect(prices.nth(1)).toBeInViewport({ ratio: 0.5 });

    // Set your table: the table stays in sight while a dish far down the list is added.
    await page.goto("/set-your-table");
    const last = page.getByRole("region", { name: "Choose your dishes" }).getByRole("listitem").nth(20).getByRole("button").first();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await expect(page.getByRole("region", { name: "Your table" }).getByText("1 plate")).toBeInViewport();

    // The newest order shows on the Orders screen without scrolling.
    const order = await createWebOrder(name);
    await signIn(page, owner);
    await page.goto("/admin/orders");
    const column = page.getByRole("region", { name: "New", exact: true });
    await expect(column.locator(`[data-order="${order.order_no}"]`)).toHaveCount(1);
    await expect(column.locator("[data-order]").first()).toBeInViewport();
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});

test("on a phone, staff have one top bar, a short dish list, and a kitchen that says what is waiting", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await stubPhotos(page);
  const owner = await createTempStaff("owner");
  const name = `E2E waiting ${Math.random().toString(36).slice(2, 8)}`;
  try {
    await createWebOrder(name);
    await signIn(page, owner);
    // The name, the new orders and signing out share one bar, which stays in sight.
    const bar = page.getByRole("banner").filter({ visible: true });
    expect((await bar.boundingBox())!.height).toBeLessThan(70);

    await page.goto("/admin/kitchen");
    await expect(page.getByRole("link", { name: /waiting to be accepted/ })).toBeVisible();
    await expect(page.getByTestId("new-orders").filter({ visible: true })).toContainText("new order");

    await page.goto("/admin/menu");
    await page.getByRole("group", { name: "Sections" }).getByRole("button", { name: "Veg Soup", exact: true }).click();
    await expect(page.getByRole("link", { name: "Edit Veg Manchow Soup" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit Chicken Lollipop" })).toHaveCount(0);
    // A search still looks everywhere.
    await page.getByRole("searchbox", { name: "Search dishes" }).fill("lollipop");
    await expect(page.getByRole("link", { name: "Edit Chicken Lollipop" })).toBeVisible();

    await page.goto("/admin/settings");
    await page.getByRole("navigation", { name: "Parts of Settings" }).getByRole("link", { name: "Alerts" }).click();
    await expect(page.getByRole("button", { name: "Save alerts" })).toBeInViewport();

    // On a wide screen the words are written out, spaced.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByTestId("new-orders").filter({ visible: true })).toHaveText(/^\d+ new orders?$/, { useInnerText: true });
  } finally {
    await removeOrders(name);
    await removeStaff([owner]);
  }
});

test("on a phone, Place order stays in reach and shows what is missing", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await stubPhotos(page);
  await page.goto("/menu");
  await page.getByRole("button", { name: /^Half / }).first().click();
  await page.goto("/checkout");
  const place = page.getByRole("button", { name: /^Place order/ });
  await expect(place).toBeInViewport({ ratio: 1 });

  // Pressed with nothing filled in, it takes the customer to the first gap.
  await place.click();
  await expect(page.getByLabel("Your name")).toBeFocused();
  await expect(page.getByLabel("Your name")).toBeInViewport();
});
