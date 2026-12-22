/**
 * The newer counter and growth tools: speaking an order, bill only and the kitchen
 * ticket, menu import, campaign groups and the Google page.
 */
import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  createTempDish,
  createTempStaff,
  keepSettings,
  removeCustomers,
  removeDishes,
  removeOrders,
  removeStaff,
  serviceDb,
  tempPhone,
} from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

const tag = () => randomUUID().slice(0, 8);
/** Letters only, so a spoken dish name is easy to read back. */
const letters = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");

test("speak an order, then bill only and kitchen tickets", async ({ page }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const dish = await createTempDish(32000);
  const name = `Quasar Kebab ${letters(5)}`;
  const guest = `E2E tools ${tag()}`;
  const db = serviceDb();
  try {
    await db.from("menu_items").update({ name }).eq("id", dish.id);
    await signIn(page, owner);
    const errors = watchForErrors(page);

    // Typed words go through the same reader as speech.
    await page.goto("/admin/pos");
    await page.getByLabel("Type what the customer said").fill(`2 ${name.toLowerCase()}`);
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await page.getByRole("button", { name: "Add 2 to the bill" }).click();
    await expect(page.getByTestId("pos-total")).toHaveText("₹640");

    // Bill only: paid and finished, and nothing for the kitchen.
    await page.getByLabel("Customer name").fill(guest);
    await page.getByRole("button", { name: "Bill only, no kitchen" }).click();
    await expect(page.getByRole("link", { name: "Print bill" })).toBeVisible();
    const billed = await db.from("orders").select("id, status, payment_status, no_kot").eq("customer_name", guest).single();
    expect(billed.data).toMatchObject({ status: "completed", payment_status: "paid", no_kot: true });
    await page.goto(`/admin/orders/${billed.data!.id}/kot`);
    await expect(page.getByText(/was a bill only/)).toBeVisible();

    // A cooked order gets a kitchen ticket with no prices on it.
    const cooked = `${guest} cooked`;
    await page.goto("/admin/pos");
    await page.getByRole("button", { name: `${name}, ₹320` }).click();
    await page.getByLabel("Customer name").fill(cooked);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByRole("link", { name: "Print KOT" })).toBeVisible();
    const order = await db.from("orders").select("id, no_kot").eq("customer_name", cooked).single();
    expect(order.data!.no_kot).toBe(false);
    await page.goto(`/admin/orders/${order.data!.id}/kot`);
    await expect(page.getByTestId("kot")).toContainText(name);
    await expect(page.getByTestId("kot")).not.toContainText("₹");
    expect(errors).toEqual([]);
  } finally {
    await removeOrders(guest);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});

test("a menu in a CSV file is read, checked and added", async ({ page }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const section = `Zz Import ${letters(5)}`;
  const first = `Zz Import Soup ${letters(5)}`;
  const second = `Zz Import Naan ${letters(5)}`;
  const db = serviceDb();
  try {
    await signIn(page, owner);
    const errors = watchForErrors(page);
    await page.goto("/admin/menu/import");
    await page.locator("#menu-file").setInputFiles({
      name: "menu.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(`Category,Name,Diet,Half,Full\n${section},${first},veg,50,90\n${section},${second},veg,,40\n`),
    });
    await page.getByRole("button", { name: "Read the menu" }).click();
    await expect(page.getByLabel("Dish name")).toHaveCount(2);
    // Taken off the list before adding.
    await page.getByRole("checkbox", { name: `Add ${second}` }).uncheck();
    await page.getByRole("button", { name: "Add 1 dish" }).click();
    await expect(page.getByText(/Added 1 dish/)).toBeVisible();

    const added = await db.from("menu_items").select("name, price_paise, item_options(name, price_paise)").eq("name", first).single();
    expect(added.data).toMatchObject({ name: first, price_paise: 9000 });
    expect(added.data!.item_options.map((o) => o.price_paise)).toContain(5000);
    expect((await db.from("menu_items").select("id").eq("name", second)).data).toHaveLength(0);
    expect(errors).toEqual([]);
  } finally {
    const found = await db.from("menu_items").select("id").like("name", "Zz Import %");
    await removeDishes(found.data?.map((row) => row.id) ?? []);
    await db.from("categories").delete().eq("name", section);
    await removeStaff([owner]);
  }
});

test("campaigns can be sent to a group, one person after another", async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const title = `E2E groups ${tag()}`;
  const [phone, other] = [tempPhone(), tempPhone()];
  const db = serviceDb();
  try {
    await db.from("customers").insert([
      { phone, name: "Zelda Groups", marketing_ok: true },
      { phone: other, name: "Zoe Groups", marketing_ok: true },
    ]);
    const context = await browser.newContext();
    // Nothing is sent: the test stops at the WhatsApp link.
    await context.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
    const page = await context.newPage();
    await signIn(page, owner);

    // A ready-made message picks its group and fills the form.
    await page.goto("/admin/growth/campaigns");
    await page.getByRole("link", { name: "We miss you" }).click();
    await expect(page).toHaveURL(/segment=lapsed&template=comeback/);
    const form = page.getByRole("form", { name: "New campaign" });
    await expect(form.getByLabel("Message")).toHaveValue(/Hi \{name\}/);
    // Somebody who joined today and never ordered is not "not seen for a while".
    await expect(page.getByText(phone)).toHaveCount(0);

    await form.getByLabel("Title (only you see it)").fill(title);
    await form.getByRole("button", { name: "Save campaign" }).click();
    await expect(page.locator(`[data-campaign="${title}"]`)).toBeVisible();

    // New guests are in the "New" group.
    await page.getByRole("link", { name: /^New \(/ }).click();
    const campaign = page.locator(`[data-campaign="${title}"]`);
    if ((await campaign.getAttribute("open")) === null) await campaign.locator("summary").click();
    await expect(campaign).toContainText(phone);

    // One person: the message uses their first name.
    const popup = page.waitForEvent("popup");
    await campaign.getByRole("listitem").filter({ hasText: phone }).getByRole("button").click();
    const whatsapp = await popup;
    await whatsapp.waitForURL(/^https:\/\/wa\.me\//);
    expect(new URL(whatsapp.url()).searchParams.get("text")).toContain("Hi Zelda, we have not seen you");
    const row = await db.from("campaigns").select("id").eq("title", title).single();
    await expect.poll(async () => (await db.from("campaign_sends").select("customer_id").eq("campaign_id", row.data!.id)).data?.length).toBe(1);
    await page.reload();
    await expect(campaign.getByText(/\d+ of \d+ sent/)).toBeVisible();

    // And the big button goes on to the next person who has not had it.
    const next = campaign.getByRole("button", { name: /^Send next:/ });
    await expect(next).toBeVisible();
    const second = page.waitForEvent("popup");
    await next.click();
    await (await second).waitForURL(/^https:\/\/wa\.me\//);
    await expect.poll(async () => (await db.from("campaign_sends").select("customer_id").eq("campaign_id", row.data!.id)).data?.length).toBe(2);
    await context.close();
  } finally {
    await db.from("campaigns").delete().eq("title", title);
    await removeCustomers([phone, other]);
    await removeStaff([owner]);
  }
});

test("the Google page makes a review link, a QR card and a reply", async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await createTempStaff("owner");
  const restore = await keepSettings(["google_review_link"]);
  try {
    const context = await browser.newContext();
    await context.route("https://wa.me/**", (route) => route.fulfill({ body: "<p>WhatsApp</p>", contentType: "text/html" }));
    const page = await context.newPage();
    await signIn(page, owner);
    const errors = watchForErrors(page);
    await page.goto("/admin/google");
    await expect(page.getByRole("heading", { level: 1, name: "Google" })).toBeVisible();

    // Only Google links are kept.
    const form = page.getByRole("form", { name: "Review link" });
    await form.getByLabel("Your Google review link").fill("https://evil.example/review");
    await form.getByRole("button", { name: "Save link" }).click();
    await expect(page.getByText(/not a Google link/)).toBeVisible();

    await form.getByLabel("Your Google review link").fill("https://g.page/r/E2ETEST/review");
    await form.getByRole("button", { name: "Save link" }).click();
    await expect(page.getByText(/Saved\./)).toBeVisible();
    await expect(page.getByAltText("QR code that opens your Google review form").last()).toBeVisible();

    // The message for a guest has the link in it.
    const ask = page.getByRole("group", { name: "Ask a guest for a review" });
    await ask.getByLabel("Guest name (optional)").fill("Asha Rao");
    await ask.getByLabel("Mobile number").fill("9876543210");
    const popup = page.waitForEvent("popup");
    await ask.getByRole("button", { name: "Open in WhatsApp" }).click();
    const whatsapp = await popup;
    await whatsapp.waitForURL(/^https:\/\/wa\.me\//);
    const url = new URL(whatsapp.url());
    expect(url.pathname).toBe("/919876543210");
    expect(url.searchParams.get("text")).toContain("Hi Asha,");
    expect(url.searchParams.get("text")).toContain("https://g.page/r/E2ETEST/review");

    // A reply for a bad review is sorry, and can be changed.
    const reply = page.getByRole("group", { name: "Reply to a review" });
    await reply.getByLabel("Stars the guest gave").selectOption("1");
    await expect(reply.getByLabel("Your reply")).toHaveValue(/sorry/);

    await expect(page.getByLabel("Business description")).toHaveValue(/FOOD CODE/);
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    await restore();
    await removeStaff([owner]);
  }
});
