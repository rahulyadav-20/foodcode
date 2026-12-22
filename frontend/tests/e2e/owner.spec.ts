import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  dishPrice,
  removeDishes,
  removeStaff,
  serviceDb,
  tempPhone,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

/** A real 1×1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

let owner: TempStaff;

test.beforeAll(async () => {
  owner = await createTempStaff("owner");
});
test.afterAll(async () => {
  await removeStaff([owner]);
});

test("the owner changes a price and still sees it after a refresh", async ({ page }) => {
  const dish = await createTempDish(32000);
  const errors = watchForErrors(page);
  try {
    await signIn(page, owner);
    await page.goto("/admin/menu");
    await page.getByRole("link", { name: `Edit ${dish.name}` }).click();
    const price = page.getByLabel("Price (₹)", { exact: true });
    await expect(price).toHaveValue("320");

    await price.fill("345.50");
    await page.getByRole("button", { name: "Save dish" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    await page.reload();
    await expect(price).toHaveValue("345.50");
    expect(await dishPrice(dish.id)).toBe(34550);

    await page.goto("/admin");
    await expect(page.getByText(`from ₹320 to ₹345.50`)).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await removeDishes([dish.id]);
  }
});

test("a bad price keeps what was typed and explains why", async ({ page }) => {
  const dish = await createTempDish(32000);
  try {
    await signIn(page, owner);
    await page.goto(`/admin/menu/${dish.id}`);
    await page.getByLabel("Description").fill("Typed just now");
    await page.getByLabel("Price (₹)", { exact: true }).fill("free");
    await page.getByRole("button", { name: "Save dish" }).click();
    await expect(page.getByText("Enter a price in rupees")).toBeVisible();
    await expect(page.getByLabel("Description")).toHaveValue("Typed just now");
    expect(await dishPrice(dish.id)).toBe(32000);
  } finally {
    await removeDishes([dish.id]);
  }
});

test("the owner adds a dish with options and a photo, marks it sold out and deletes it", async ({
  page,
}) => {
  const name = `Test kulfi ${randomUUID().slice(0, 8)}`;
  const errors = watchForErrors(page);
  const db = serviceDb();
  try {
    await signIn(page, owner);
    await page.goto("/admin/menu/new");
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Price (₹)", { exact: true }).fill("120");
    await page.getByLabel("Category", { exact: true }).selectOption({ label: "Veg Soup" });
    await page.getByRole("button", { name: "Add dish" }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

    const newOption = page.locator("form", {
      has: page.getByRole("button", { name: "Add option" }),
    });
    await newOption.getByLabel("Type").selectOption("size");
    await newOption.getByLabel("Option name").fill("Large");
    await newOption.getByLabel("Option price (₹)").fill("180");
    await newOption.getByRole("button", { name: "Add option" }).click();
    await expect(page.locator('[data-option="Large"]')).toBeVisible();

    // Too large to shrink, being unreadable: stopped with a reason, nothing sent.
    const fileInput = page.getByLabel("Add a photo");
    await fileInput.setInputFiles({
      name: "huge.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(5 * 1024 * 1024),
    });
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByText("This photo is larger than 3 MB")).toBeVisible();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

    // A file that only pretends to be a picture is refused.
    await fileInput.setInputFiles({
      name: "fake.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg onload=alert(1)>"),
    });
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByText("Use a JPEG, PNG or WebP photo.")).toBeVisible();

    await fileInput.setInputFiles({ name: "kulfi.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Upload photo" }).click();
    const photo = page.getByRole("img", { name: `Photo of ${name}` });
    await expect(photo).toBeVisible();
    // The picture really loads, through Next's image optimiser.
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    await page.getByRole("button", { name: `Mark ${name} sold out` }).click();
    await expect(page.getByRole("button", { name: `Put ${name} back in stock` })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: `Put ${name} back in stock` })).toBeVisible();

    await page.getByRole("button", { name: "Delete dish" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete dish" }).click();
    await expect(page).toHaveURL(/\/admin\/menu$/);
    // Next keeps the previous page in the document, hidden, so check what is on screen.
    // Inside "main" only: Next.js has its own hidden screen-reader announcer.
    await expect(page.getByRole("main").getByText(name).filter({ visible: true })).toHaveCount(0);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    expect((await db.from("menu_items").select("id").eq("name", name)).data).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    const left = await db.from("menu_items").select("id").eq("name", name);
    await removeDishes((left.data ?? []).map((row) => row.id));
  }
});

test("the owner manages categories and feasts", async ({ page }) => {
  const tag = randomUUID().slice(0, 8);
  const category = `Test category ${tag}`;
  const feast = `Test feast ${tag}`;
  const dish = await createTempDish();
  const db = serviceDb();
  try {
    await signIn(page, owner);

    await page.goto("/admin/categories");
    const addForm = page.getByRole("form", { name: "Add category" });
    await addForm.getByLabel("New category name").fill(category);
    await addForm.getByRole("button", { name: "Add" }).click();
    const row = page.locator(`[data-category="${category}"]`);
    await expect(row).toBeVisible();
    await row.getByText("Edit", { exact: true }).click();
    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(row).toHaveCount(0);

    await page.goto("/admin/feasts/new");
    await page.getByLabel("Name", { exact: true }).fill(feast);
    await page.getByLabel("Price (₹)", { exact: true }).fill("500");
    await page.getByLabel("Dish 1", { exact: true }).selectOption({ label: dish.name });
    await page.getByLabel("Quantity of dish 1").fill("3");
    await page.getByRole("button", { name: "Add feast" }).click();
    await expect(page.getByRole("heading", { name: feast, level: 1 })).toBeVisible();

    await page.getByLabel("Price (₹)", { exact: true }).fill("550");
    await page.getByRole("button", { name: "Save feast" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    // A row removed but not saved is back after leaving and returning.
    await page.getByRole("button", { name: "Add another dish" }).click();
    await page.getByRole("button", { name: "Remove dish 1" }).click();
    await page.getByRole("link", { name: "← All feasts" }).click();
    await page.getByRole("link", { name: `Edit ${feast}` }).click();
    const rows = page.getByLabel(/^Quantity of dish/).filter({ visible: true });
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveValue("3");

    await page.goto("/admin/feasts");
    await expect(page.getByText(`3 × ${dish.name}`)).toBeVisible();
    await page.getByRole("button", { name: `Mark ${feast} sold out` }).click();
    await expect(page.getByRole("button", { name: `Put ${feast} back in stock` })).toBeVisible();

    const saved = await db
      .from("feasts")
      .select("price_paise, is_sold_out, feast_items(quantity)")
      .eq("name", feast)
      .single();
    expect(saved.data).toEqual({
      price_paise: 55000,
      is_sold_out: true,
      feast_items: [{ quantity: 3 }],
    });
  } finally {
    const left = await db.from("feasts").select("id").eq("name", feast);
    for (const row of left.data ?? []) {
      await db.from("feasts").delete().eq("id", row.id);
      await db.from("activity_logs").delete().eq("entity_id", row.id);
    }
    await db.from("categories").delete().eq("name", category);
    await removeDishes([dish.id]);
  }
});

test("the owner creates a cashier, who cannot manage the menu or staff", async ({
  page,
  browser,
}) => {
  const tag = randomUUID().slice(0, 8);
  const cashier = {
    id: "",
    name: `Test cashier ${tag}`,
    email: `test-cashier-${tag}@gmail.com`,
    password: `temporary-${tag}`,
  };
  const db = serviceDb();
  try {
    await signIn(page, owner);
    await page.goto("/admin/staff");
    const form = page.getByRole("form", { name: "Add staff member" });
    await form.getByLabel("Full name").fill(cashier.name);
    await form.getByLabel("Gmail").fill(cashier.email);
    await form.getByLabel("Mobile number").fill(tempPhone().slice(3));
    await form.getByLabel("Temporary password").fill(cashier.password);
    await form.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator(`[data-staff="${cashier.email}"]`)).toBeVisible();

    const context = await browser.newContext();
    const cashierPage = await context.newPage();
    await signIn(cashierPage, cashier);
    await expect(cashierPage.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveText(
      ["Overview", "Orders", "Counter", "Bookings", "Customers", "Closing", "Settings", "Attendance"],
    );
    for (const path of ["/admin/menu", "/admin/staff", "/admin/kitchen"]) {
      await cashierPage.goto(path);
      await expect(cashierPage, path).toHaveURL(/\/admin\/no-access$/);
    }
    await context.close();
  } finally {
    const made = await db.from("staff").select("id").eq("email", cashier.email).maybeSingle();
    if (made.data) await removeStaff([{ ...cashier, id: made.data.id }]);
  }
});
