/**
 * Opens every screen at phone, tablet and desktop widths, checks that nothing
 * spills sideways or errors, and saves screenshots to test-results/screens.
 */
import { expect, test } from "@playwright/test";

import { createTempStaff, removeStaff, serviceDb, type TempStaff } from "../support";
import { signIn, watchForErrors } from "./helpers";

const SIZES = [
  { name: "phone", width: 360, height: 740, scheme: "light" },
  { name: "tablet", width: 768, height: 1024, scheme: "dark" },
  { name: "desktop", width: 1280, height: 900, scheme: "light" },
] as const;

let owner: TempStaff;

test.beforeAll(async () => {
  owner = await createTempStaff("owner");
});
test.afterAll(async () => {
  await removeStaff([owner]);
});

for (const size of SIZES) {
  test(`screens fit a ${size.name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: size.scheme });
    const errors = watchForErrors(page);

    const db = serviceDb();
    const dish = await db.from("menu_items").select("id").eq("slug", "butter-chicken").single();
    const feast = await db.from("feasts").select("id").eq("slug", "family-thali").single();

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

    await page.goto("/");
    await check("home");
    await page.goto("/admin/login");
    await check("login");
    await signIn(page, owner);

    const screens = [
      ["overview", "/admin", "Overview"],
      ["menu", "/admin/menu", "Dishes"],
      ["dish", `/admin/menu/${dish.data!.id}`, "Butter chicken"],
      ["dish-new", "/admin/menu/new", "Add dish"],
      ["categories", "/admin/categories", "Categories"],
      ["feasts", "/admin/feasts", "Feasts"],
      ["feast", `/admin/feasts/${feast.data!.id}`, "Family thali"],
      ["staff", "/admin/staff", "Staff"],
      ["kitchen", "/admin/kitchen", "Kitchen"],
    ];
    for (const [name, path, heading] of screens) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await check(name);
    }
    expect(errors).toEqual([]);
  });
}
