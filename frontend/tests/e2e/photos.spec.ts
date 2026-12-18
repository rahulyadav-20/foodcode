import { expect, test } from "@playwright/test";

import { createTempDish, createTempStaff, removeDishes, removeStaff, serviceDb } from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

test("a large phone photo is attached inside Edit dish", async ({ page }) => {
  const owner = await createTempStaff("owner");
  const dish = await createTempDish();
  const db = serviceDb();
  let path: string | null = null;
  try {
    await signIn(page, owner);
    const errors = watchForErrors(page);
    await page.goto("/admin/menu");
    // The list itself has no photo button: the photo lives inside Edit.
    await expect(page.getByRole("link", { name: `Edit ${dish.name}` })).toBeVisible();
    await expect(page.getByText("Add photo")).toHaveCount(0);
    await page.getByRole("link", { name: `Edit ${dish.name}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: dish.name })).toBeVisible();

    // A noisy picture, as big as a phone camera makes.
    const base64 = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2600;
      canvas.height = 2000;
      const paint = canvas.getContext("2d")!;
      const pixels = paint.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        pixels.data.set([Math.random() * 255, Math.random() * 255, Math.random() * 255, 255], i);
      }
      paint.putImageData(pixels, 0, 0);
      return canvas.toDataURL("image/jpeg", 1).split(",")[1];
    });
    const buffer = Buffer.from(base64, "base64");
    expect(buffer.length).toBeGreaterThan(3 * 1024 * 1024);

    await page.getByLabel("Add a photo").setInputFiles({ name: "camera.jpg", mimeType: "image/jpeg", buffer });
    await expect(page.getByText("The photo is ready to upload.")).toBeVisible();
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByLabel("Replace photo")).toBeVisible({ timeout: 20_000 });

    const saved = await db.from("menu_items").select("photo_path").eq("id", dish.id).single();
    path = saved.data!.photo_path;
    const file = await db.storage.from("menu-photos").download(path!);
    expect(file.data!.size).toBeLessThan(3 * 1024 * 1024);
    const shown = page.getByRole("img", { name: `Photo of ${dish.name}` });
    await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  } finally {
    if (path) await db.storage.from("menu-photos").remove([path]);
    await removeDishes([dish.id]);
    await removeStaff([owner]);
  }
});
