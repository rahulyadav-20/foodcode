import { expect, test, type Page } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  removeDishes,
  removeStaff,
  serviceDb,
} from "../../../backend/tests/support";
import { signIn, stubPhotos, watchForErrors } from "./helpers";

const card = (page: Page, name: string) =>
  page.getByRole("article", { name, exact: true }).filter({ visible: true });
const orderButton = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^Order \d+$/ });
const orderList = (page: Page) => page.getByRole("dialog", { name: "Your order list" });

test("the menu shows the card's half and full prices", async ({ page }) => {
  await stubPhotos(page);
  const errors = watchForErrors(page);
  await page.goto("/menu");

  const soup = card(page, "Veg Manchow Soup");
  await expect(soup.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" })).toBeVisible();
  await expect(soup.getByRole("button", { name: "Full ₹90: Veg Manchow Soup" })).toBeVisible();
  const rice = card(page, "Chicken Manchurian Rice");
  await expect(rice.getByRole("button")).toHaveText(["Half ₹140", "Full ₹220"]);
  await expect(page.getByText("Prices are inclusive of taxes.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("changes made in admin appear on the website, and a sold-out dish cannot be added", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const dish = await createTempDish(9000);
  try {
    await page.goto("/menu");
    await card(page, dish.name).getByRole("button", { name: `Add ₹90: ${dish.name}` }).click();
    await expect(orderButton(page)).toHaveText("Order 1");

    await signIn(page, owner);
    await page.goto(`/admin/menu/${dish.id}`);
    await page.getByLabel("Price (₹)", { exact: true }).fill("95");
    await page.getByRole("button", { name: "Save dish" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    await page.goto("/menu");
    await expect(card(page, dish.name).getByRole("button", { name: `Add ₹95: ${dish.name}` })).toBeVisible();

    await page.goto(`/admin/menu/${dish.id}`);
    await page.getByRole("button", { name: `Mark ${dish.name} sold out` }).click();
    await expect(page.getByRole("button", { name: `Put ${dish.name} back in stock` })).toBeVisible();

    await page.goto("/menu");
    await expect(card(page, dish.name).getByRole("button", { name: /Sold out.*cannot be added/ })).toBeDisabled();
    // The one added earlier is still listed, but no longer counted.
    await expect(orderButton(page)).toHaveText("Order 0");
    await orderButton(page).click();
    await expect(orderList(page).getByText("Sold out, not counted")).toBeVisible();
    await expect(orderList(page).getByTestId("order-total")).toHaveText("₹0");

    // A hidden dish leaves the website, even for a signed-in owner.
    await serviceDb().from("menu_items").update({ is_active: false }).eq("id", dish.id);
    await page.reload();
    await expect(card(page, "Veg Manchow Soup")).toBeVisible();
    await expect(card(page, dish.name)).toHaveCount(0);
  } finally {
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});

test("the order list adds up, stays after a reload and can be cleared", async ({ page }) => {
  await page.goto("/menu");
  const half = page.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" });
  await half.click();
  await half.click();
  await page.getByRole("button", { name: "Full ₹90: Veg Hot & Sour Soup" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added Veg Hot & Sour Soup (Full)" })).toBeVisible();
  await expect(orderButton(page)).toHaveText("Order 3");

  await page.reload();
  await expect(orderButton(page)).toHaveText("Order 3");
  await orderButton(page).click();
  const list = orderList(page);
  await expect(list.getByTestId("order-total")).toHaveText("₹190");
  await list.getByRole("button", { name: "One less Veg Manchow Soup" }).click();
  await expect(list.getByTestId("order-total")).toHaveText("₹140");
  await list.getByRole("button", { name: "Clear the list" }).click();
  await expect(list.getByText("Your list is empty.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
});

test("the menu can be searched, filtered and read as a flip book", async ({ page }) => {
  await page.goto("/menu");
  await page.getByRole("searchbox", { name: "Search dishes" }).fill("paneer");
  await expect(page.getByText("6 dishes")).toBeVisible();
  await page.getByRole("button", { name: "Non-veg", exact: true }).click();
  await expect(page.getByText("No dishes match your search.")).toBeVisible();
  await page.getByRole("button", { name: "Show everything" }).click();

  await page.getByRole("button", { name: "Flip book" }).click();
  const book = page.getByRole("region", { name: /^Menu book/ });
  await book.getByRole("button", { name: "Open the menu book" }).click();
  await expect(page.getByText(/^Pages 1–2 of/)).toBeVisible();
  await expect(book.getByRole("heading")).toHaveText(["What’s inside", "Veg Soup"]);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(/^Pages 3–4 of/)).toBeVisible();
  await book.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^Pages 5–6 of/)).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(/^Pages 3–4 of/)).toBeVisible();
});

test("the menu book on the home page turns by swiping and takes an order", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const book = page.getByRole("region", { name: /^Menu book\. / });
  await book.getByRole("button", { name: "Open the menu book" }).click();
  await expect(page.getByText(/^Page 1 of/)).toBeVisible();
  await book.getByRole("button", { name: /^Open Veg Soup, page 2/ }).click();
  await expect(page.getByText(/^Page 2 of/)).toBeVisible();

  // A swipe that starts on a price turns the page and adds nothing.
  const half = book.getByRole("button", { name: /^Half ₹50: Veg Manchow Soup/ });
  await page.waitForTimeout(1200);
  const box = (await half.boundingBox())!;
  const drag = async (by: number) => {
    await page.mouse.move(box.x + 30, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 30 + by, box.y + 20, { steps: 8 });
    await page.mouse.up();
  };
  await drag(-110);
  await expect(page.getByText(/^Page 3 of/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^View order/ })).toHaveCount(0);
  await page.waitForTimeout(1200);
  await drag(110);
  await expect(page.getByText(/^Page 2 of/)).toBeVisible();

  await half.click();
  await expect(page.getByRole("button", { name: "View order: 1 item, ₹50" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("dishes land on the 3D table, which survives leaving the page", async ({ page }) => {
  await stubPhotos(page);
  const errors = watchForErrors(page);
  await page.goto("/set-your-table");
  await page.getByRole("button", { name: "Full ₹190: Chicken Lollipop" }).click();
  const table = page.getByRole("img", { name: "A table for four in 3D with Chicken Lollipop" });
  await expect(table.locator("canvas")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Menu" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Our menu/i })).toBeVisible();
  await nav.getByRole("link", { name: "Set your table" }).click();
  await expect(table.locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "Flat", exact: true }).click();
  await expect(page.getByRole("img", { name: "A table for four with Chicken Lollipop" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("without WebGL the flat table is used", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith("webgl") ? null : original.call(this, type as "2d", ...(rest as []));
    } as typeof original;
  });
  const errors = watchForErrors(page);
  await page.goto("/set-your-table");
  await expect(page.getByRole("img", { name: "An empty table for four" })).toBeVisible();
  await expect(page.getByRole("button", { name: "3D", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" }).click();
  await expect(page.getByRole("img", { name: "A table for four with Veg Manchow Soup" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the menu book shows whole pages on small phones and tablets, and lets go of the mouse", async ({ page }) => {
  for (const [width, height] of [[320, 640], [360, 740], [768, 1024], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/menu");
    await page.getByRole("button", { name: "Flip book" }).click();
    const book = page.getByRole("region", { name: /^Menu book/ });
    const next = page.getByRole("button", { name: "Next", exact: true });
    await book.getByRole("button", { name: "Open the menu book" }).click();
    // The arrow keys still work, though the cover that was pressed has gone.
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(width < 768 ? /^Page 2 of/ : /^Pages 3–4 of/)).toBeVisible();
    for (; ; await next.click()) {
      const { hidden, sideways } = await book.evaluate((element) => ({
        hidden: Math.max(0, ...[...element.querySelectorAll(".book-face:not([inert]) .overflow-y-auto")].map((e) => e.scrollHeight - e.clientHeight)),
        sideways: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect({ width, hidden, sideways }).toEqual({ width, hidden: 0, sideways: 0 });
      if (await next.isDisabled()) break;
    }

    // Pressed inside, let go outside, then only moved across.
    const box = (await book.boundingBox())!;
    const y = Math.max(box.y, 90) + 60;
    await page.mouse.move(box.x + 3, y);
    await page.mouse.down();
    await page.mouse.move(box.x - 4, y);
    await page.mouse.up();
    await page.mouse.move(box.x + box.width / 2, y, { steps: 4 });
    expect(await book.evaluate((e) => [...e.querySelectorAll<HTMLElement>(".book-sheet")].some((x) => x.style.transition === "none"))).toBe(false);

    await page.goto("/set-your-table");
    await expect(page.getByRole("region", { name: "Choose your dishes" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("a plate on the 3D table says its name when tapped, seen from above or close up", async ({ page }) => {
  // Without motion the table stands still, so the plate can be found.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 1100 });
  const errors = watchForErrors(page);
  await page.goto("/set-your-table");
  await page.getByRole("button", { name: "Half ₹50: Veg Manchow Soup" }).click();
  const table = page.getByRole("img", { name: "A table for four in 3D with Veg Manchow Soup" });
  await expect(table.locator("canvas")).toBeVisible();
  const above = page.getByRole("button", { name: "Look from above" });
  await above.click();
  await expect(above).toHaveAttribute("aria-pressed", "true");
  const name = page.getByText("Veg Manchow Soup · Half", { exact: true });
  await expect(async () => {
    const box = (await table.boundingBox())!;
    // Round the table at the distance of a guest's place.
    for (let i = 0; i < 12 && !(await name.isVisible()); i++) {
      const angle = (i * Math.PI) / 6;
      await page.mouse.click(box.x + box.width * (0.5 + Math.cos(angle) * 0.19), box.y + box.height * (0.5 + Math.sin(angle) * 0.19));
      await page.waitForTimeout(100);
    }
    await expect(name).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(name).toBeVisible();
  expect(errors).toEqual([]);
});

test("the home page turns the table by itself and can be paused", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("/");
  // The opening animation shows on a first visit only.
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.locator(".intro")).toBeHidden();
  await page.reload();
  await expect(page.locator(".intro")).toBeHidden();

  await expect(page.getByText("02 / 06")).toBeVisible({ timeout: 8000 });
  await page.getByRole("button", { name: "Pause animation" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "paused");
  await page.getByRole("button", { name: "Next dish" }).click();
  await expect(page.getByText("03 / 06")).toBeVisible();
  expect(errors).toEqual([]);
});

test("visitors who ask for less motion get a still page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByText("01 / 06")).toBeVisible();
  await expect(page.locator(".intro")).toBeHidden();
  await expect(page.locator(".ticker-track")).toHaveCSS("animation-name", "none");
  // Longer than one turn of the table.
  await page.waitForTimeout(5000);
  await expect(page.getByText("01 / 06")).toBeVisible();
});

test("the owner adds contact details and an offer, and they appear on the website", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const db = serviceDb();
  const keys = ["address", "phone", "email", "seating_note", "opening_hours"];
  const before = await db.from("settings").select("*").in("key", keys);
  const offer = `Test offer ${owner.id.slice(0, 8)}`;
  // The map is Google's; the test does not send it anything.
  await page.route("https://www.google.com/**", (route) => route.fulfill({ body: "<p>map</p>", contentType: "text/html" }));
  try {
    await signIn(page, owner);
    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings" }).click();
    await page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("link", { name: "Website" }).click();
    const details = page.getByRole("form", { name: "Restaurant details" });
    await details.getByLabel("Address").fill("1 Test Street, Test Town");
    await details.getByLabel("Phone").fill("+91 00000 00000");
    // Nearly all day, so tests that order at the same time are not turned away.
    await details.getByLabel("Opens at").fill("00:00");
    await details.getByLabel("Closes at").fill("23:59");
    await details.getByRole("button", { name: "Save details" }).click();
    await expect(details.getByText("Saved. The website now shows these details.")).toBeVisible();

    const adding = page.getByRole("form", { name: "Add offer" });
    await adding.getByLabel("New offer title").fill(offer);
    await adding.getByLabel("Details").fill("Only during tests.");
    await adding.getByRole("button", { name: "Add offer" }).click();
    await expect(adding.getByText(`Added ${offer}.`)).toBeVisible();

    await page.goto("/contact");
    await expect(page.getByText("1 Test Street, Test Town")).toBeVisible();
    await expect(page.getByRole("link", { name: "+91 00000 00000" })).toHaveAttribute("href", "tel:+910000000000");
    await expect(page.getByText("12:00 AM to 11:59 PM")).toBeVisible();
    await expect(page.locator("iframe[title='Map to FOOD CODE']")).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Offers" }).getByRole("heading", { name: offer })).toBeVisible();
  } finally {
    const made = await db.from("offers").delete().eq("title", offer).select("id");
    for (const row of made.data ?? []) await db.from("activity_logs").delete().eq("entity_id", row.id);
    // Deleting and inserting puts every column back, including who last saved.
    await db.from("settings").delete().in("key", keys);
    await db.from("settings").insert(before.data!);
    await removeStaff([owner]);
  }
});
