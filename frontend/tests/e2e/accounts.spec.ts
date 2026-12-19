import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import {
  createTempStaff,
  removeStaff,
  serviceDb,
  tempPhone,
  type TempStaff,
} from "../../../backend/tests/support";
import { signIn } from "./helpers";

const LOGIN = "Gmail or mobile number";

/** Presses "Sign in" and waits for the server's answer. */
async function attempt(page: Page, login: string, password: string) {
  await page.getByLabel(LOGIN).fill(login);
  await page.getByLabel("Password").fill(password);
  const answered = page.waitForResponse((r) => r.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in" }).click();
  await answered;
}

async function withPhone(member: TempStaff) {
  const phone = tempPhone();
  await serviceDb().from("staff").update({ phone }).eq("id", member.id).throwOnError();
  return phone.slice(3);
}

async function openLogin(page: Page) {
  await serviceDb().from("rate_limits").delete().like("key", "login:ip:%");
  await page.goto("/admin/login");
}

test("staff sign in with their mobile number, however they type it", async ({ page }) => {
  const cashier = await createTempStaff("cashier");
  try {
    const mobile = await withPhone(cashier);
    await openLogin(page);
    await attempt(page, `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`, cashier.password);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  } finally {
    await removeStaff([cashier]);
  }
});

test("number and email share one limit, and give nothing away", async ({ page }) => {
  const cashier = await createTempStaff("cashier");
  try {
    const mobile = await withPhone(cashier);
    await openLogin(page);
    const alert = page.locator("form").getByRole("alert");

    await attempt(page, tempPhone().slice(3), "not the password");
    await expect(alert).toHaveText("Wrong login or password.");

    for (const login of [mobile, mobile, mobile, cashier.email, cashier.email]) {
      await attempt(page, login, "not the password");
      await expect(alert).toHaveText("Wrong login or password.");
    }
    await attempt(page, mobile, cashier.password);
    await expect(alert).toContainText("Too many attempts");
  } finally {
    await removeStaff([cashier]);
  }
});

test("the owner decides each person's Gmail and mobile number", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 8);
  const [owner, cashier] = await Promise.all([createTempStaff("owner"), createTempStaff("cashier")]);
  const added = `test-added-${tag}@gmail.com`;
  try {
    await signIn(page, owner);
    await page.goto("/admin/staff");
    const row = (email: string) => page.locator(`[data-staff="${email}"]`);
    const save = (email: string) => row(email).getByRole("button", { name: "Save", exact: true }).click();

    // A login made before Gmail was asked for can still be saved as it is.
    const mobile = tempPhone().slice(3);
    await expect(row(cashier.email)).toContainText("This is not a Gmail address");
    await row(cashier.email).getByLabel("Mobile number").fill(mobile);
    await save(cashier.email);
    await expect(row(cashier.email)).toContainText(`${cashier.email} · ${mobile}`);

    // A new address must be a Gmail one.
    await row(cashier.email).getByLabel("Gmail", { exact: true }).fill(`test-${tag}@yahoo.com`);
    await save(cashier.email);
    await expect(row(cashier.email).getByRole("alert")).toHaveText(
      "Use a Gmail address, ending in @gmail.com.",
    );

    const old = cashier.email;
    const next = `test-cashier-${tag}@gmail.com`;
    await row(old).getByLabel("Gmail", { exact: true }).fill(next);
    await save(old);
    await expect(row(next)).toBeVisible();
    await expect(row(next)).not.toContainText("This is not a Gmail address");

    // The person signs in with the new address or the number, and not the old one.
    const context = await browser.newContext();
    const other = await context.newPage();
    await openLogin(other);
    await attempt(other, old, cashier.password);
    await expect(other.locator("form").getByRole("alert")).toHaveText("Wrong login or password.");
    await attempt(other, next, cashier.password);
    await expect(other.getByRole("button", { name: "Sign out" })).toBeVisible();
    await other.getByRole("button", { name: "Sign out" }).click();
    await expect(other).toHaveURL(/\/admin\/login$/);
    await attempt(other, mobile, cashier.password);
    await expect(other.getByRole("button", { name: "Sign out" })).toBeVisible();
    await context.close();

    // Adding someone: Gmail only, and a number nobody else has.
    const form = page.getByRole("form", { name: "Add staff member" });
    await form.getByLabel("Full name").fill(`Test added ${tag}`);
    await form.getByLabel("Gmail").fill(`test-added-${tag}@yahoo.com`);
    await form.getByLabel("Mobile number").fill(mobile);
    await form.getByLabel("Temporary password").fill(`temporary-${tag}`);
    await form.getByRole("button", { name: "Create account" }).click();
    await expect(form).toContainText("Use a Gmail address, ending in @gmail.com.");

    await form.getByLabel("Gmail").fill(added);
    await form.getByRole("button", { name: "Create account" }).click();
    await expect(form.getByRole("alert")).toHaveText(
      "Another staff member already has this mobile number.",
    );
    // Nothing is left behind by the refusal, so the same Gmail can be used again.
    await form.getByLabel("Mobile number").fill(tempPhone().slice(3));
    await form.getByRole("button", { name: "Create account" }).click();
    await expect(row(added)).toBeVisible();

    // The owner's own row offers no way to change role or access.
    await expect(row(owner.email).getByLabel("Role")).toHaveCount(0);
    await expect(row(owner.email).getByLabel("Can sign in")).toHaveCount(0);
    await expect(row(owner.email)).toContainText("Cannot be changed here.");

    // The owner can change their own address and stays signed in.
    const mine = `test-owner-${tag}@gmail.com`;
    await row(owner.email).getByLabel("Gmail", { exact: true }).fill(mine);
    await save(owner.email);
    await expect(row(mine)).toContainText("(you)");
    await page.reload();
    await expect(row(mine)).toBeVisible();
  } finally {
    const made = await serviceDb().from("staff").select("id").eq("email", added).maybeSingle();
    if (made.data) await removeStaff([{ id: made.data.id, email: added, password: "", name: "" }]);
    await removeStaff([cashier, owner]);
  }
});
