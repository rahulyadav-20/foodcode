/**
 * Opens every screen at phone, tablet and desktop widths, checks that nothing
 * spills sideways or errors, and saves screenshots to test-results/screens.
 */
import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempFeast,
  createTempBooking,
  createTempStaff,
  createTempTable,
  createWebOrder,
  removeFeasts,
  removeOrders,
  removeStaff,
  removeTables,
  serviceDb,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

const SIZES = [
  { name: "phone", width: 360, height: 740, scheme: "light" },
  { name: "tablet", width: 768, height: 1024, scheme: "dark" },
  { name: "desktop", width: 1280, height: 900, scheme: "light" },
] as const;

let owner: TempStaff;
let dish: { id: string };
let feast: { id: string; name: string };
let order: { token: string };
let table: { id: string };
let booking: { token: string };
const customer = `E2E screens ${Math.random().toString(36).slice(2, 10)}`;

test.beforeAll(async () => {
  owner = await createTempStaff("owner");
  const found = await serviceDb()
    .from("menu_items")
    .select("id")
    .eq("slug", "chicken-lollipop")
    .single();
  dish = found.data!;
  feast = await createTempFeast(dish.id);
  order = await createWebOrder(customer);
  // A second one, accepted, so the kitchen screen has a ticket on it.
  const cooking = await createWebOrder(customer);
  await serviceDb().from("orders").update({ status: "accepted" }).eq("id", cooking.id);
  // And one typed in from Zomato, which has its own lines on these screens.
  const app = await serviceDb().rpc("place_order", {
    p_order: {
      idempotency_key: randomUUID(),
      type: "takeaway",
      name: customer,
      app: "zomato",
      app_ref: String(Math.floor(1e9 + Math.random() * 9e9)),
      app_total_paise: 20_500,
    },
    p_lines: [{ type: "dish", id: dish.id, sizeId: null, addonIds: [], qty: 1 }],
    p_staff_id: owner.id,
  });
  if (app.error) throw new Error(app.error.message);
  table = await createTempTable();
  booking = await createTempBooking(table.id, customer);
});
test.afterAll(async () => {
  await removeOrders(customer);
  await removeTables([table.id]);
  await removeFeasts([feast.id]);
  await removeStaff([owner]);
});

for (const size of SIZES) {
  test(`screens fit a ${size.name}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: size.scheme });
    const errors = watchForErrors(page);

    const check = async (name: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: `test-results/screens/${size.name}-${name}.png`,
        fullPage: true,
      });
    };

    // Skips the opening animation, so it is not in the screenshots.
    await page.addInitScript(() => localStorage.setItem("fc-intro", "1"));
    const site = [
      ["home", "/", /Code it/i],
      ["site-menu", "/menu", /Our menu/i],
      ["site-table", "/set-your-table", /Set your own table/i],
      ["site-contact", "/contact", /Visit us/i],
      ["site-privacy", "/privacy", /Privacy/],
      ["site-terms", "/terms", /Terms/],
      ["site-refunds", "/refunds", /Refunds/],
      // The table page above has put a dish in the list.
      ["site-checkout", "/checkout", /Check out/i],
      ["site-order", `/order/${order.token}`, /Waiting for the restaurant/i],
      ["site-book", "/book", /Book a table/i],
      ["site-booking", `/booking/${booking.token}`, /Waiting for the restaurant/i],
    ] as const;
    for (const [name, path, heading] of site) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      // Wait for whatever is read from the database.
      await expect(page.getByRole("status").filter({ hasText: /^Loading…$/ })).toHaveCount(0);
      if (name === "site-table") {
        await page.getByRole("button", { name: "Full ₹190: Chicken Lollipop" }).click();
        await expect(page.locator("canvas")).toBeVisible();
      }
      await check(name);
    }
    await page.goto("/admin/login");
    await check("login");
    await signIn(page, owner);

    const screens = [
      ["overview", "/admin", "Overview"],
      ["menu", "/admin/menu", "Dishes"],
      ["dish", `/admin/menu/${dish.id}`, "Chicken Lollipop"],
      ["dish-new", "/admin/menu/new", "Add dish"],
      ["menu-import", "/admin/menu/import", "Import a menu"],
      ["categories", "/admin/categories", "Categories"],
      ["feasts", "/admin/feasts", "Feasts"],
      ["feast", `/admin/feasts/${feast.id}`, feast.name],
      ["staff", "/admin/staff", "Staff"],
      ["website", "/admin/website", "Website"],
      ["kitchen", "/admin/kitchen", "Kitchen"],
      ["deliveries", "/admin/deliveries", "Deliveries"],
      ["orders", "/admin/orders", "Orders"],
      ["pos", "/admin/pos", "Counter order"],
      ["bookings", "/admin/bookings", "Bookings"],
      ["reports", "/admin/reports?period=30d", "Reports"],
      ["inventory", "/admin/inventory", "Inventory"],
      ["purchases", "/admin/inventory/purchases", "Purchases"],
      ["recipes", "/admin/inventory/recipes", "Recipes"],
      ["recipe", `/admin/inventory/recipes/${dish.id}`, "Chicken Lollipop"],
      ["count", "/admin/inventory/count", "Count and wastage"],
      ["expenses", "/admin/expenses", "Expenses"],
      ["growth", "/admin/growth", "Discount, coupons and points"],
      ["campaigns", "/admin/growth/campaigns", "Campaigns"],
      ["google", "/admin/google", "Google"],
      ["customers", "/admin/growth/customers", "Customers"],
      ["feedback", "/admin/growth/feedback", "Feedback"],
      ["attendance", "/admin/attendance", "Attendance"],
      ["closing", "/admin/closing", "Day closing"],
      ["printer", "/admin/printer", "Printer"],
      ["settings", "/admin/settings", "Settings"],
      ["tables", "/admin/tables", "Tables"],
      ["data", "/admin/data", "Database"],
      ["data-table", "/admin/data/orders", "orders"],
      ["data-query", "/admin/data/query", "Query"],
      ["data-history", "/admin/data/history", "History"],
    ];
    for (const [name, path, heading] of screens) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await check(name);
    }
    expect(errors).toEqual([]);
  });
}
