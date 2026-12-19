/**
 * Staff accounts, as the database itself sees them: only the owner decides who
 * has one, what they may do and what they sign in with.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTempStaff,
  removeStaff,
  serviceDb,
  signedInDb,
  tempPhone,
  type TempStaff,
} from "../support";

let owner: TempStaff;
let manager: TempStaff;
let kitchen: TempStaff;

beforeAll(async () => {
  [owner, manager, kitchen] = await Promise.all([
    createTempStaff("owner"),
    createTempStaff("manager"),
    createTempStaff("kitchen"),
  ]);
});

afterAll(async () => {
  await removeStaff([manager, kitchen, owner]);
});

const loginEmail = async (id: string) =>
  (await serviceDb().auth.admin.getUserById(id)).data.user?.email;

describe("staff accounts", () => {
  it("are the owner's alone: a manager cannot add one or change anyone's", async () => {
    const db = await signedInDb(manager);
    const added = await db.from("staff").insert({
      id: randomUUID(),
      email: "test-sneaky@gmail.com",
      full_name: "Test sneaky",
      role: "owner",
    });
    expect(added.error?.code).toBe("42501");

    const changes = [{ role: "owner" }, { phone: tempPhone() }, { email: "test-sneaky@gmail.com" }] as const;
    for (const change of changes) {
      for (const id of [manager.id, kitchen.id]) {
        const result = await db.from("staff").update(change).eq("id", id).select("id");
        expect(result.data).toEqual([]);
      }
    }
  });

  it("keep a login's email to what the owner wrote down", async () => {
    const db = serviceDb();
    const next = `test-moved-${randomUUID().slice(0, 8)}@gmail.com`;

    // Changing the login alone is what a person doing it for themselves would do.
    const alone = await db.auth.admin.updateUserById(kitchen.id, { email: next });
    expect(alone.error).not.toBeNull();
    expect(await loginEmail(kitchen.id)).toBe(kitchen.email);

    // The owner writes the staff row first, and then the login follows.
    const asOwner = await signedInDb(owner);
    await asOwner.from("staff").update({ email: next }).eq("id", kitchen.id).throwOnError();
    const follows = await db.auth.admin.updateUserById(kitchen.id, { email: next, email_confirm: true });
    expect(follows.error).toBeNull();
    expect(await loginEmail(kitchen.id)).toBe(next);
    kitchen.email = next;
    await signedInDb(kitchen);

    // A new password is still the owner's to set.
    kitchen.password = `test-${randomUUID()}`;
    const reset = await db.auth.admin.updateUserById(kitchen.id, { password: kitchen.password });
    expect(reset.error).toBeNull();
    await signedInDb(kitchen);
  });

  it("give one mobile number to one person, written one way", async () => {
    const db = await signedInDb(owner);
    const phone = tempPhone();
    expect((await db.from("staff").update({ phone }).eq("id", manager.id)).error).toBeNull();

    const twice = await db.from("staff").update({ phone }).eq("id", kitchen.id);
    expect(twice.error?.code).toBe("23505");

    const loose = await db.from("staff").update({ phone: phone.slice(3) }).eq("id", kitchen.id);
    expect(loose.error?.code).toBe("23514");
  });

  it("log a change of sign-in details", async () => {
    const db = await signedInDb(owner);
    const phone = tempPhone();
    await db.from("staff").update({ phone }).eq("id", owner.id).throwOnError();

    const log = await db
      .from("activity_logs")
      .select("action, actor_id, details")
      .eq("entity_id", owner.id)
      .eq("action", "staff_updated");
    expect(log.data).toHaveLength(1);
    expect(log.data?.[0]).toMatchObject({
      actor_id: owner.id,
      details: { from_phone: null, to_phone: phone, to_email: owner.email },
    });
  });
});
