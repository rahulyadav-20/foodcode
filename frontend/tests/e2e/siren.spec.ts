import { expect, test } from "@playwright/test";

import { createTempStaff, removeStaff } from "../../../backend/tests/support";
import { startSiren } from "../../src/lib/siren";
import { signIn, watchForErrors } from "./helpers";

test("a new order sets off a siren until it is dealt with or stopped", async ({ page }) => {
  test.setTimeout(90_000);
  const cook = await createTempStaff("kitchen");
  try {
    await signIn(page, cook);
    const errors = watchForErrors(page);
    // What the screen is told is decided here, so other tests' orders cannot ring it.
    let orders: string[] = [];
    await page.route("**/admin/live", (route) => route.fulfill({ json: { orders, bookings: [], ping: 0 } }));
    // A computer has no motor, so what the page asks of it is written down.
    await page.addInitScript(() => {
      const buzzes: unknown[] = [];
      Object.assign(window, { buzzes });
      navigator.vibrate = (pattern) => buzzes.push(pattern) > 0;
    });
    const buzzes = () => page.evaluate(() => (window as unknown as { buzzes: unknown[] }).buzzes);
    await page.clock.install();
    const hear = async (now: string[]) => {
      orders = now;
      const answered = page.waitForResponse("**/admin/live");
      await page.clock.runFor(10_000);
      await answered;
    };
    const stop = page.getByRole("button", { name: "Stop siren" });

    // The screen is opened again with sound wanted: one press on the bell turns it on.
    await page.evaluate(() => window.localStorage.setItem("fc-alert-sound", "on"));
    await page.goto("/admin/kitchen");
    await page.getByRole("button", { name: "Turn sound on" }).click();
    await expect(page.getByRole("button", { name: "Sound on" })).toBeVisible();

    await hear([]);
    await expect(stop).toHaveCount(0);
    await hear(["first"]);
    await expect(stop).toBeVisible();
    // No buzz while the siren is still ordinary, then one as it turns loud.
    await page.clock.runFor(4_000);
    expect(await buzzes()).toEqual([]);
    await page.clock.runFor(1_500);
    expect(await buzzes()).toEqual([[700, 300, 700, 300]]);
    // Still waiting, so still ringing.
    await hear(["first"]);
    await expect(stop).toBeVisible();
    // Dealt with, on this screen or another.
    await hear([]);
    await expect(stop).toHaveCount(0);
    // The buzzing is called off too, and does not start again.
    const after = await buzzes();
    expect(after.at(-1)).toBe(0);
    await page.clock.runFor(8_000);
    expect(await buzzes()).toEqual(after);

    await hear(["second"]);
    await stop.click();
    await expect(stop).toHaveCount(0);
    await hear(["second"]);
    await expect(stop).toHaveCount(0);
    await hear(["second", "third"]);
    await expect(stop).toBeVisible();
    // Turning the sound off silences it too.
    await page.getByRole("button", { name: "Sound on" }).click();
    await expect(stop).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await removeStaff([cook]);
  }
});

test("the siren is ordinary for five seconds and then loud", async ({ page }) => {
  await page.goto("/privacy");
  // Made without speakers, so the sound itself can be measured.
  const levels = await page.evaluate(async (source) => {
    const context = new OfflineAudioContext(1, 44_100 * 10, 44_100);
    new Function("context", `(${source})(context)`)(context);
    const samples = (await context.startRendering()).getChannelData(0);
    const level = (from: number, to: number) => {
      const part = samples.subarray(from * 44_100, to * 44_100);
      return Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length);
    };
    return { before: level(1, 5), after: level(6, 10) };
  }, startSiren.toString());
  expect(levels.before).toBeGreaterThan(0.05);
  expect(levels.after / levels.before).toBeGreaterThan(5);
  console.log("siren level before and after 5 s:", levels);
});
