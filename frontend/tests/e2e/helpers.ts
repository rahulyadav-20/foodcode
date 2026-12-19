import { expect, type Page } from "@playwright/test";

import { serviceDb, type TempStaff } from "../../../backend/tests/support";

export async function signIn(page: Page, member: TempStaff) {
  // Every test signs in from this one computer, which would soon reach the
  // limit for one address. The limit for one account is left alone.
  await serviceDb().from("rate_limits").delete().like("key", "login:ip:%");
  await page.goto("/admin/login");
  await page.getByLabel("Gmail or mobile number").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

/** Collects script errors and failed requests seen while a test runs. */
export function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * The real menu has no photos. Other tests add and remove dishes with photos
 * while this one runs, so a photo removed half way is not this test's error.
 */
export async function stubPhotos(page: Page) {
  await page.route(/\/_next\/image\?|\/storage\/v1\/object\/public\/menu-photos\//, (route) =>
    route.fulfill({ body: PIXEL, contentType: "image/png" }),
  );
}
