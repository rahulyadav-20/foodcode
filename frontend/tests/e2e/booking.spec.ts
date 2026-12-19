/**
 * Booking a table from a phone, and what staff do with it. Every test has its
 * own table, so they can run side by side. Global setup keeps the place open.
 */
import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type Page } from "@playwright/test";

import {
  createTempStaff,
  createTempTable,
  removeStaff,
  removeTables,
  serviceDb,
  tempPhone,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

const PHONE = { width: 390, height: 844 };
const tag = () => `E2E ${randomUUID().slice(0, 8)}`;

async function phonePage(browser: Browser) {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true });
  return context.newPage();
}

const tableChoice = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(name) });

async function fill(page: Page, table: string, guest: string) {
  await tableChoice(page, table).check();
  await page.getByLabel("Your name").fill(guest);
  // A number of its own, so other tests' bookings do not fill its places.
  await page.getByLabel("Mobile number").fill(tempPhone().slice(3));
}

const bookings = async (tableId: string) => {
  const { data, error } = await serviceDb().from("reservations").select("status, booking_no, guests, occasion").eq("table_id", tableId);
  if (error) throw error;
  return data;
};

async function staffPage(browser: Browser, member: TempStaff) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, member);
  await page.goto("/admin/bookings");
  return page;
}

test("a guest books a table, and staff confirm, seat and free it", async ({ browser }) => {
  test.setTimeout(90_000);
  const cashier = await createTempStaff("cashier");
  const table = await createTempTable();
  const name = tag();
  try {
    const staff = await staffPage(browser, cashier);
    const guest = await phonePage(browser);
    const errors = [watchForErrors(staff), watchForErrors(guest)];

    await guest.goto("/");
    await guest.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Book" }).click();
    await expect(guest.getByRole("heading", { level: 1, name: /Book a table/i })).toBeVisible();
    await fill(guest, table.name, name);
    await guest.getByLabel("Occasion (optional)").selectOption("Birthday");
    await guest.getByRole("button", { name: "Book table" }).click();
    await expect(guest).toHaveURL(/\/booking\/[0-9a-f-]{36}$/);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Waiting for the restaurant");
    // The private link does not say who booked.
    await expect(guest.getByText(name)).toHaveCount(0);
    const [made] = await bookings(table.id);
    expect(made).toMatchObject({ status: "pending", guests: 2, occasion: "Birthday" });

    // The staff screen is not reloaded from here on.
    const card = staff.locator(`[data-booking="${made.booking_no}"]`);
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toContainText(name);
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Confirmed", { timeout: 20_000 });

    const floor = staff.locator(`[data-floor="${table.name}"]`);
    await card.getByRole("button", { name: "Arrived" }).click();
    await expect(floor).toHaveAttribute("data-state", "occupied");
    await floor.getByRole("button", { name: "Bill asked" }).click();
    await expect(floor).toHaveAttribute("data-state", "billing");
    await floor.getByRole("button", { name: "Free table" }).click();
    await expect(floor).toHaveAttribute("data-state", "free");
    await expect(card).toContainText("Finished");

    expect(errors.flat()).toEqual([]);
    await Promise.all([guest.context().close(), staff.context().close()]);
  } finally {
    await removeTables([table.id]);
    await removeStaff([cashier]);
  }
});

test("two guests pressing Book at the same moment make one booking", async ({ browser }) => {
  const table = await createTempTable();
  try {
    const guests = await Promise.all([phonePage(browser), phonePage(browser)]);
    for (const [i, page] of guests.entries()) {
      await page.goto("/book");
      await fill(page, table.name, `${tag()} ${i}`);
    }
    await Promise.all(guests.map((page) => page.getByRole("button", { name: "Book table" }).click()));

    const won = () => guests.filter((page) => /\/booking\//.test(page.url()));
    await expect.poll(() => won().length).toBe(1);
    const lost = guests.find((page) => !/\/booking\//.test(page.url()))!;
    await expect(lost.getByRole("alert").filter({ hasText: "just been taken" })).toBeVisible();
    // The floor plan is read again, and now shows the table as gone.
    await expect(tableChoice(lost, table.name)).toBeDisabled();
    expect(await bookings(table.id)).toHaveLength(1);
    await Promise.all(guests.map((page) => page.context().close()));
  } finally {
    await removeTables([table.id]);
  }
});

test("staff take a booking, cancel it, mark a no-show and seat a walk-in", async ({ browser }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const table = await createTempTable();
  const name = tag();
  try {
    const staff = await staffPage(browser, owner);
    const errors = watchForErrors(staff);

    const form = staff.getByRole("form", { name: "Take a booking" });
    const tomorrow = new Date(Date.now() + 29.5 * 3_600_000).toISOString().slice(0, 10);
    await form.getByLabel("Date").fill(tomorrow);
    await form.getByLabel("Time").selectOption("19:00");
    await form.getByLabel("Table").selectOption({ label: `${table.name} (4 seats)` });
    await form.getByLabel("Guest name").fill(name);
    await form.getByLabel("Guest mobile").fill("9876543210");
    await form.getByRole("button", { name: "Add booking" }).click();
    await expect(form.getByRole("status")).toContainText("Booked for");

    const [made] = await bookings(table.id);
    expect(made.status).toBe("confirmed");
    const card = staff.locator(`[data-booking="${made.booking_no}"]`);
    // Too soon to say whether they came.
    await expect(card.getByRole("button", { name: "Arrived" })).toHaveCount(0);
    await expect(card.getByRole("button", { name: "No-show" })).toHaveCount(0);
    await card.getByRole("button", { name: "Cancel booking" }).click();
    const dialog = staff.getByRole("alertdialog");
    await dialog.getByLabel("Reason (optional)").fill("Kitchen closed that evening");
    await dialog.getByRole("button", { name: "Cancel booking" }).click();
    await expect(card).toContainText("Reason: Kitchen closed that evening");

    const { data: saved } = await serviceDb().from("reservations").select("token").eq("table_id", table.id).single();
    const guest = await phonePage(browser);
    await guest.goto(`/booking/${saved!.token}`);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Cancelled");
    await expect(guest.getByText("Reason: Kitchen closed that evening")).toBeVisible();

    // A guest whose time has passed.
    const late = await serviceDb()
      .from("reservations")
      .insert({
        idempotency_key: randomUUID(),
        source: "web",
        status: "confirmed",
        table_id: table.id,
        table_name: table.name,
        starts_at: new Date(Date.now() - 20 * 60_000).toISOString(),
        ends_at: new Date(Date.now() + 100 * 60_000).toISOString(),
        guests: 2,
        customer_name: `${name} late`,
        customer_phone: "+919876543210",
      })
      .select("booking_no")
      .single();
    const missed = staff.locator(`[data-booking="${late.data!.booking_no}"]`);
    await expect(missed).toBeVisible({ timeout: 20_000 });
    await missed.getByRole("button", { name: "No-show" }).click();
    await expect(missed).toContainText("Did not come");

    const floor = staff.locator(`[data-floor="${table.name}"]`);
    await floor.getByLabel("Walk-in guests").fill("3");
    await floor.getByRole("button", { name: "Seat" }).click();
    await expect(floor).toHaveAttribute("data-state", "occupied");
    await expect(floor).toContainText("3 seated");

    // While they sit there, the table is not offered for the coming hour.
    await guest.goto("/book");
    await expect(tableChoice(guest, table.name)).toBeDisabled();
    await expect(guest.getByRole("radio", { name: new RegExp(table.name) }).locator("..")).toContainText("In use");

    expect(errors).toEqual([]);
    await Promise.all([guest.context().close(), staff.context().close()]);
  } finally {
    await removeTables([table.id]);
    await removeStaff([owner]);
  }
});
