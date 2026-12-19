import { expect, test } from "@playwright/test";

import { createTempStaff, removeStaff, serviceDb } from "../../../backend/tests/support";
import { signIn } from "./helpers";

test("an error on the server is noted for the owner", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const noted = () => serviceDb().from("app_errors").select("message").eq("path", "/admin/login");
  try {
    // A sign-in request with the wrong kind of contents, which the server cannot read.
    await page.route("**/admin/login", (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      return route.continue({
        headers: { ...request.headers(), "content-type": "text/plain;charset=UTF-8" },
        postData: '["x","y"]',
      });
    });
    await page.goto("/admin/login");
    await page.getByLabel("Gmail or mobile number").fill("nobody@gmail.com");
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.poll(async () => (await noted()).data?.length ?? 0).toBeGreaterThan(0);
    await page.unroute("**/admin/login");

    await signIn(page, owner);
    await page.goto("/admin");
    const card = page.getByRole("alert").filter({ hasText: "in the last day" });
    await expect(card).toContainText("/admin/login");
  } finally {
    await serviceDb().from("app_errors").delete().eq("path", "/admin/login");
    await removeStaff([owner]);
  }
});
