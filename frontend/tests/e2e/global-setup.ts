import { keepSettings, serviceDb, setSetting } from "../../../backend/tests/support";

/**
 * Forgets login and order attempts from earlier runs, and keeps the restaurant
 * open while the tests order. Returns what puts the settings back afterwards.
 */
export default async function globalSetup() {
  const db = serviceDb();
  await db.from("rate_limits").delete().neq("key", "");
  const restore = await keepSettings(["opening_hours", "ordering_paused", "whatsapp_number", "delivery", "delivery_paused", "discount"]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  await setSetting("ordering_paused", false);
  await setSetting("delivery_paused", false);
  // The tests add up bills themselves.
  await setSetting("discount", { enabled: false, percent: 0, max_paise: 0, min_paise: 0 });

  return restore;
}
