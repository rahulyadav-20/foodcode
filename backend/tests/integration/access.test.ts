/**
 * Checks the database's own rules, without the website in between. This is the
 * last line of defence if a server check were ever missed.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MENU } from "../../scripts/lib/menu";
import {
  anonDb,
  createTempDish,
  createTempStaff,
  dishPrice,
  removeDishes,
  removeStaff,
  serviceDb,
  signedInDb,
  type TempStaff,
} from "../support";

let owner: TempStaff;
let cashier: TempStaff;
let kitchen: TempStaff;
let visible: { id: string; name: string };
let hidden: { id: string; name: string };

beforeAll(async () => {
  [owner, cashier, kitchen] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("cashier"),
    createTempStaff("kitchen"),
  ]);
  [visible, hidden] = await Promise.all([createTempDish(), createTempDish()]);
  await serviceDb().from("menu_items").update({ is_active: false }).eq("id", hidden.id);
});

afterAll(async () => {
  await removeDishes([visible?.id, hidden?.id].filter(Boolean));
  await removeStaff([cashier, kitchen, owner]);
});

describe("seeded menu", () => {
  it("has all 47 dishes from the menu card, each with a Half price", async () => {
    const { data } = await serviceDb()
      .from("menu_items")
      .select("slug, item_options(kind, name)")
      .in("slug", MENU.dishes.map((d) => d.slug));
    expect(data).toHaveLength(47);
    for (const dish of data ?? []) {
      expect(dish.item_options, dish.slug).toContainEqual({ kind: "size", name: "Half" });
    }
  });
});

describe("public visitors", () => {
  it("see the active menu and nothing hidden", async () => {
    const { data } = await anonDb()
      .from("menu_items")
      .select("id")
      .in("id", [visible.id, hidden.id]);
    expect(data?.map((d) => d.id)).toEqual([visible.id]);
  });

  it("see public settings only", async () => {
    const { data, error } = await anonDb().from("settings").select("key, is_public");
    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((row) => row.is_public)).toBe(true);
  });

  it("cannot read staff, logs or rate limits, or change the menu", async () => {
    const db = anonDb();
    expect((await db.from("staff").select("*")).error?.code).toBe("42501");
    expect((await db.from("activity_logs").select("*")).error?.code).toBe("42501");
    expect((await db.from("rate_limits").select("*")).error?.code).toBe("42501");
    const update = await db.from("menu_items").update({ price_paise: 1 }).eq("id", visible.id);
    expect(update.error?.code).toBe("42501");
    const rpc = await db.rpc("consume_rate_limit", { p_key: "x", p_max: 1, p_window_seconds: 1 });
    expect(rpc.error).not.toBeNull();
  });

  it("cannot sign themselves up", async () => {
    const { data, error } = await anonDb().auth.signUp({
      email: `test-signup-${randomUUID()}@foodcode.test`,
      password: "a long enough password",
    });
    expect(error).not.toBeNull();
    expect(data.user).toBeNull();
  });
});

describe.each(["kitchen", "cashier"] as const)("the %s role", (role) => {
  const member = () => (role === "kitchen" ? kitchen : cashier);

  it("cannot change prices, add or delete dishes", async () => {
    const db = await signedInDb(member());
    const update = await db
      .from("menu_items")
      .update({ price_paise: 1 })
      .eq("id", visible.id)
      .select("id");
    expect(update.data).toEqual([]);

    const removal = await db.from("menu_items").delete().eq("id", visible.id).select("id");
    expect(removal.data).toEqual([]);

    const insert = await db.from("categories").insert({ name: "Test sneaky", slug: "test-sneaky" });
    expect(insert.error?.code).toBe("42501");
    expect(await dishPrice(visible.id)).toBe(32000);
  });

  it("cannot save a feast, upload a photo or add staff", async () => {
    const db = await signedInDb(member());
    const feast = await db.rpc("save_feast", {
      p_feast: {
        slug: "test-sneaky",
        name: "Test sneaky",
        serves: "",
        includes: [],
        price_paise: 100,
        is_sold_out: false,
        is_active: true,
        sort_order: 1,
      },
      p_items: [{ item_id: visible.id, quantity: 1 }],
    });
    expect(feast.error?.code).toBe("42501");

    const upload = await db.storage
      .from("menu-photos")
      .upload(`test/${randomUUID()}.png`, new Uint8Array([1]), { contentType: "image/png" });
    expect(upload.error).not.toBeNull();

    const promote = await db
      .from("staff")
      .update({ role: "owner" })
      .eq("id", member().id)
      .select("id");
    expect(promote.data).toEqual([]);
  });

  it("cannot read the activity log", async () => {
    const db = await signedInDb(member());
    expect((await db.from("activity_logs").select("id")).data).toEqual([]);
  });
});

describe("the owner", () => {
  it("can change a price, and the database records who did it", async () => {
    const db = await signedInDb(owner);
    const { error } = await db
      .from("menu_items")
      .update({ price_paise: 35000 })
      .eq("id", visible.id);
    expect(error).toBeNull();

    const log = await db
      .from("activity_logs")
      .select("action, actor_id, details")
      .eq("entity_id", visible.id);
    expect(log.data).toEqual([
      {
        action: "price_changed",
        actor_id: owner.id,
        details: { name: visible.name, from_paise: 32000, to_paise: 35000 },
      },
    ]);
  });

  it("cannot write or erase log entries", async () => {
    const db = await signedInDb(owner);
    const forged = await db.from("activity_logs").insert({
      actor_name: "x",
      action: "x",
      entity_type: "x",
      entity_id: "x",
    });
    expect(forged.error?.code).toBe("42501");
    expect((await db.from("activity_logs").delete().eq("entity_id", visible.id)).error?.code).toBe(
      "42501",
    );
  });

  it("cannot change their own role or access, only their other details", async () => {
    const db = await signedInDb(owner);
    for (const change of [{ role: "manager" }, { is_active: false }] as const) {
      const result = await db.from("staff").update(change).eq("id", owner.id);
      expect(result.error?.message).toContain("cannot change your own role");
    }
    const renamed = await db.from("staff").update({ full_name: owner.name }).eq("id", owner.id);
    expect(renamed.error).toBeNull();
  });

  it("can be changed by the backend, which still cannot leave no owner", async () => {
    const db = serviceDb();
    const { count } = await db
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("role", "owner")
      .eq("is_active", true);
    // Only meaningful when the temporary owner is the only one.
    if (count !== 1) return;
    const { error } = await db.from("staff").update({ is_active: false }).eq("id", owner.id);
    expect(error?.message).toContain("at least one active owner");
  });
});

describe("offers", () => {
  it("are public only while shown, can be changed by the owner alone, and are logged", async () => {
    const title = `Test offer ${randomUUID().slice(0, 8)}`;
    const cashierDb = await signedInDb(cashier);
    expect((await cashierDb.from("offers").insert({ title })).error?.code).toBe("42501");

    const ownerDb = await signedInDb(owner);
    const added = await ownerDb.from("offers").insert({ title }).select("id").single();
    expect(added.error).toBeNull();
    const id = added.data!.id;
    try {
      expect((await anonDb().from("offers").select("id").eq("id", id)).data).toHaveLength(1);
      expect((await anonDb().from("offers").delete().eq("id", id)).error?.code).toBe("42501");

      await ownerDb.from("offers").update({ is_active: false }).eq("id", id);
      expect((await anonDb().from("offers").select("id").eq("id", id)).data).toHaveLength(0);

      const log = await serviceDb().from("activity_logs").select("action, actor_id").eq("entity_id", id).order("id");
      expect(log.data).toEqual([
        { action: "offer_added", actor_id: owner.id },
        { action: "offer_changed", actor_id: owner.id },
      ]);
    } finally {
      await serviceDb().from("offers").delete().eq("id", id);
      await serviceDb().from("activity_logs").delete().eq("entity_id", id);
    }
  });
});

describe("turned-off accounts and rate limits", () => {
  it("removes all access as soon as a staff member is turned off", async () => {
    const temp = await createTempStaff("cashier");
    try {
      const db = await signedInDb(temp);
      expect((await db.from("menu_items").select("id").eq("id", hidden.id)).data).toHaveLength(1);
      await serviceDb().from("staff").update({ is_active: false }).eq("id", temp.id);
      expect((await db.from("menu_items").select("id").eq("id", hidden.id)).data).toHaveLength(0);
    } finally {
      await removeStaff([temp]);
    }
  });

  it("stops counting as allowed after the limit", async () => {
    const db = serviceDb();
    const key = `test:${randomUUID()}`;
    const attempt = async () =>
      (await db.rpc("consume_rate_limit", { p_key: key, p_max: 3, p_window_seconds: 60 })).data;
    expect([await attempt(), await attempt(), await attempt(), await attempt()]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    await db.from("rate_limits").delete().eq("key", key);
  });
});
