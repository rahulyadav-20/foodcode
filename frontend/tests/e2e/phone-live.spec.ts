import { randomUUID } from "node:crypto";
import { networkInterfaces } from "node:os";

import { expect, test } from "@playwright/test";

import { createTempStaff, createWebOrder, removeOrders, removeStaff, signedInDb } from "../../../backend/tests/support";
import { signIn, watchForErrors } from "./helpers";

// This computer's address on the Wi-Fi: what a phone types to reach it.
const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((address) => address && !address.internal && address.family === "IPv4")?.address;

test("a kitchen screen on another device shows new orders without reaching the database", async ({ browser }) => {
  test.skip(!lanAddress, "This computer is on no network.");
  test.setTimeout(90_000);
  const [owner, cook] = await Promise.all([createTempStaff("owner"), createTempStaff("kitchen")]);
  const name = `E2E phone ${randomUUID().slice(0, 8)}`;
  const databasePort = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).port;
  const context = await browser.newContext({ baseURL: `http://${lanAddress}:3100` });
  try {
    const kitchen = await context.newPage();
    const toDatabase: string[] = [];
    kitchen.on("request", (request) => {
      if (new URL(request.url()).port === databasePort) toDatabase.push(request.url());
    });
    kitchen.on("websocket", (socket) => {
      if (new URL(socket.url()).port === databasePort) toDatabase.push(socket.url());
    });
    await signIn(kitchen, cook);
    const errors = watchForErrors(kitchen);
    const looked = kitchen.waitForResponse((response) => response.url().endsWith("/admin/live"));
    await kitchen.goto("/admin/kitchen");
    expect((await looked).status()).toBe(200);

    const order = await createWebOrder(name);
    const counter = await signedInDb(owner);
    expect((await counter.rpc("change_order_status", { p_order_id: order.id, p_to: "accepted" })).error).toBeNull();

    // No reload: the screen hears of it by asking the website.
    await expect(kitchen.locator(`[data-order="${order.order_no}"]`)).toBeVisible({ timeout: 25_000 });
    expect(toDatabase).toEqual([]);
    expect(errors).toEqual([]);

    // Signed out, there is nothing to hear.
    await context.clearCookies();
    const refused = await context.request.get("/admin/live", { maxRedirects: 0 });
    expect(refused.status()).toBe(307);
  } finally {
    await context.close();
    await removeOrders(name);
    await removeStaff([owner, cook]);
  }
});
