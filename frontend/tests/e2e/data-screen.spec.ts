import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { createTempStaff, removeStaff, serviceDb } from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

test("the owner looks at, edits, deletes and queries the data", async ({ page }) => {
  test.setTimeout(90_000);
  const owner = await createTempStaff("owner");
  const tag = `E2E data ${randomUUID().slice(0, 8)}`;
  const db = serviceDb();
  try {
    await db
      .from("expenses")
      .insert({ idempotency_key: randomUUID(), spent_on: "2020-01-05", category: "Gas", amount_paise: 4200, note: tag })
      .throwOnError();
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, owner);
    const errors = watchForErrors(page);

    await page.goto("/admin/data");
    await expect(page.getByRole("heading", { level: 1, name: "Database" })).toBeVisible();
    await page.getByRole("link", { name: /^expenses / }).click();
    await page.getByRole("textbox", { name: "Search this table" }).fill(tag);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByText("1 row", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Open" }).click();

    const form = page.getByRole("form", { name: "Edit row" });
    await form.getByLabel("amount_paise").fill("9900");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form.getByText("Saved.")).toBeVisible();
    await expect(form.getByLabel("amount_paise")).toHaveValue("9900");
    const saved = await db.from("expenses").select("amount_paise, spent_on").eq("note", tag).single();
    expect(saved.data).toEqual({ amount_paise: 9900, spent_on: "2020-01-05" });
    await page.screenshot({ path: test.info().outputPath("row.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await page.getByRole("button", { name: "Delete row" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete row" }).click();
    await expect(page).toHaveURL(/\/admin\/data\/expenses$/);
    expect((await db.from("expenses").select("id").eq("note", tag)).data).toEqual([]);

    await page.getByRole("link", { name: "History" }).click();
    const newest = page.getByRole("listitem").filter({ hasText: owner.name }).first();
    await newest.getByText("Deleted from expenses").click();
    await expect(newest).toContainText(`note: ${tag}`);

    await page.getByRole("link", { name: "Query" }).click();
    await page.getByRole("button", { name: "Best selling dishes" }).click();
    await expect(page.getByRole("textbox", { name: "Query" })).toHaveValue(/group by i\.name/);
    await page.getByRole("textbox", { name: "Query" }).fill("select slug, price_paise from menu_items order by slug limit 3");
    await page.getByRole("button", { name: "Run" }).click();
    await expect(page.getByRole("status").filter({ hasText: "3 rows" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("query.png"), fullPage: true });
    const file = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download CSV" }).click();
    const csv = readFileSync(await (await file).path(), "utf8");
    expect(csv.split("\r\n")).toHaveLength(4);
    expect(csv).toContain("slug,price_paise");

    await page.getByRole("textbox", { name: "Query" }).fill("delete from expenses");
    await page.getByRole("button", { name: "Run" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Only questions" })).toBeVisible();

    await page.goto("/admin/data/staff");
    await expect(page.getByText("This table can only be looked at.")).toBeVisible();
    // Another test may delete a staff row at any moment, so open this test's own.
    await page.getByRole("textbox", { name: "Search this table" }).fill(owner.name);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByText("1 row", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Open" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "One row of staff" })).toBeVisible();
    await expect(page.locator("dl")).toContainText("email");
    await expect(page.getByRole("button", { name: "Delete row" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);

    expect(errors).toEqual([]);
    expect((await db.from("app_errors").select("path, message").like("path", "/admin/data%")).data).toEqual([]);
  } finally {
    await db.from("expenses").delete().eq("note", tag);
    await removeStaff([owner]);
  }
});
