/**
 * Table booking as the database enforces it, whatever the website sends.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  anonDb,
  createTempStaff,
  createTempTable,
  keepSettings,
  removeOrders,
  removeStaff,
  removeTables,
  serviceDb,
  setSetting,
  signedInDb,
  type TempStaff,
} from "../support";

const PREFIX = `Test ${randomUUID().slice(0, 8)}`;
const PHONE = "+919000000000";
const HOUR = 3_600_000;

let cashier: TempStaff;
let kitchen: TempStaff;
let restore: () => Promise<void>;
const tables: string[] = [];

beforeAll(async () => {
  restore = await keepSettings(["opening_hours"]);
  await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  [cashier, kitchen] = await Promise.all([createTempStaff("cashier"), createTempStaff("kitchen")]);
});

afterAll(async () => {
  await removeOrders(PREFIX);
  await removeTables(tables);
  await restore?.();
  await removeStaff([cashier, kitchen]);
});

/** A table of its own for each test, so they cannot disturb each other. */
async function newTable() {
  const table = await createTempTable();
  tables.push(table.id);
  return table;
}

/** A time from now, in hours. */
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

const booking = (tableId: string, startsAt: string, extra: Record<string, unknown> = {}) => ({
  idempotency_key: randomUUID(),
  table_id: tableId,
  starts_at: startsAt,
  guests: 2,
  name: `${PREFIX} guest`,
  phone: PHONE,
  ...extra,
});

const book = (details: ReturnType<typeof booking>, staffId?: string) =>
  serviceDb().rpc("place_reservation", { p_booking: details as never, p_staff_id: staffId });

async function booked(tableId: string, startsAt: string, staffId?: string) {
  const { data, error } = await book(booking(tableId, startsAt), staffId);
  if (error) throw new Error(error.message);
  return data as { id: string; booking_no: number; token: string; created: boolean };
}

async function statusOf(id: string) {
  const { data } = await serviceDb().from("reservations").select("status").eq("id", id).single();
  return data!.status;
}

async function stateOf(tableId: string, startsAt: string, guests = 2) {
  const { data } = await serviceDb().rpc("table_availability", { p_starts: startsAt, p_guests: guests });
  return (data as { id: string; state: string }[]).find((table) => table.id === tableId)!.state;
}

describe("booking a table", () => {
  it("gives one of two requests sent together", async () => {
    const table = await newTable();
    const at = inHours(48);
    const results = await Promise.all([book(booking(table.id, at)), book(booking(table.id, at))]);
    expect(results.filter((result) => !result.error)).toHaveLength(1);
    expect(results.find((result) => result.error)!.error!.message).toBe("table_taken");
    const { count } = await serviceDb().from("reservations").select("*", { count: "exact", head: true }).eq("table_id", table.id);
    expect(count).toBe(1);
  });

  it("refuses any overlap, in the database itself", async () => {
    const table = await newTable();
    await booked(table.id, inHours(50));
    expect((await book(booking(table.id, inHours(51)))).error?.message).toBe("table_taken");
    expect((await book(booking(table.id, inHours(49)))).error?.message).toBe("table_taken");
    // The next booking may start as the first one ends.
    expect((await book(booking(table.id, inHours(52.01)))).error).toBeNull();

    // Even a direct insert that skips the rules is refused.
    const direct = await serviceDb().from("reservations").insert({
      idempotency_key: randomUUID(),
      source: "web",
      status: "pending",
      table_id: table.id,
      table_name: table.name,
      starts_at: inHours(50.5),
      ends_at: inHours(51.5),
      guests: 2,
      customer_name: `${PREFIX} direct`,
      customer_phone: PHONE,
    });
    expect(direct.error?.code).toBe("23P01");
  });

  it("makes one booking from a double tap", async () => {
    const table = await newTable();
    const details = booking(table.id, inHours(30));
    const [first, second] = await Promise.all([book(details), book(details)]);
    expect(first.error ?? second.error).toBeNull();
    const ids = [first.data, second.data].map((data) => (data as { id: string }).id);
    expect(ids[0]).toBe(ids[1]);
  });

  it("checks the guests, the time and the opening hours", async () => {
    const table = await newTable();
    const refused = async (details: ReturnType<typeof booking>) => (await book(details)).error?.message;
    expect(await refused(booking(table.id, inHours(-1)))).toBe("past_time");
    expect(await refused(booking(table.id, inHours(24 * 70)))).toBe("too_far");
    expect(await refused(booking(table.id, inHours(24), { guests: 5 }))).toBe("too_many_guests");
    expect(await refused(booking(randomUUID(), inHours(24)))).toBe("bad_table");
    expect(await refused(booking(table.id, inHours(24), { phone: "" }))).toBe("contact_required");

    await setSetting("opening_hours", { open: "12:00", close: "22:00" });
    const day = new Date(Date.now() + 72 * HOUR).toISOString().slice(0, 10);
    const at = (time: string) => `${day}T${time}:00+05:30`;
    expect(await refused(booking(table.id, at("11:30")))).toBe("outside_hours");
    // Less than an hour before closing.
    expect(await refused(booking(table.id, at("21:30")))).toBe("outside_hours");
    expect(await refused(booking(table.id, at("20:00")))).toBeUndefined();
    await setSetting("opening_hours", { open: "00:00", close: "00:00" });
  });

  it("shows which tables can be had, and frees a cancelled one", async () => {
    const table = await newTable();
    const at = inHours(26);
    expect(await stateOf(table.id, at)).toBe("free");
    expect(await stateOf(table.id, at, 5)).toBe("small");
    const made = await booked(table.id, at);
    expect(await statusOf(made.id)).toBe("pending");
    expect(await stateOf(table.id, at)).toBe("booked");

    const db = await signedInDb(cashier);
    expect((await db.rpc("change_reservation", { p_id: made.id, p_to: "cancelled", p_reason: "Asked to" })).error).toBeNull();
    expect(await stateOf(table.id, at)).toBe("free");
    const log = await serviceDb().from("activity_logs").select("actor_id, action").eq("entity_id", made.id);
    expect(log.data).toEqual([{ actor_id: cashier.id, action: "booking_cancelled" }]);
    // A cancelled booking cannot come back.
    const back = await db.rpc("change_reservation", { p_id: made.id, p_to: "confirmed" });
    expect(back.error?.message).toBe("invalid_status_change");
  });
});

describe("staff at the tables", () => {
  it("confirm, seat and free a booked table", async () => {
    const table = await newTable();
    const db = await signedInDb(cashier);
    const move = (id: string, to: "confirmed" | "arrived" | "no_show" | "completed") =>
      db.rpc("change_reservation", { p_id: id, p_to: to });

    const made = await booked(table.id, inHours(1));
    expect((await move(made.id, "no_show")).error?.message).toBe("too_early");
    expect((await move(made.id, "confirmed")).error).toBeNull();
    expect((await move(made.id, "arrived")).error).toBeNull();
    const session = await serviceDb().from("table_sessions").select("id, reservation_id").eq("table_id", table.id).single();
    expect(session.data!.reservation_id).toBe(made.id);

    expect((await db.rpc("close_table", { p_session_id: session.data!.id })).error).toBeNull();
    expect(await statusOf(made.id)).toBe("completed");
    expect(await stateOf(table.id, inHours(0))).toBe("free");

    const later = await booked(table.id, inHours(30));
    expect((await move(later.id, "arrived")).error?.message).toBe("too_early");
  });

  it("mark a guest who never came", async () => {
    const table = await newTable();
    // A booking whose time has passed cannot be made, only reached.
    const { data } = await serviceDb()
      .from("reservations")
      .insert({
        idempotency_key: randomUUID(),
        source: "web",
        status: "confirmed",
        table_id: table.id,
        table_name: table.name,
        starts_at: inHours(-0.5),
        ends_at: inHours(1.5),
        guests: 2,
        customer_name: `${PREFIX} late`,
        customer_phone: PHONE,
      })
      .select("id")
      .single();
    const db = await signedInDb(cashier);
    expect((await db.rpc("open_table", { p_table_id: table.id, p_guests: 2 })).error?.message).toBe("table_booked");
    expect((await db.rpc("change_reservation", { p_id: data!.id, p_to: "no_show" })).error).toBeNull();
    expect((await db.rpc("open_table", { p_table_id: table.id, p_guests: 2 })).error).toBeNull();
  });

  it("seat a walk-in, and the table is not offered now", async () => {
    const table = await newTable();
    const db = await signedInDb(cashier);
    expect((await db.rpc("open_table", { p_table_id: table.id, p_guests: 3 })).error).toBeNull();
    expect((await db.rpc("open_table", { p_table_id: table.id, p_guests: 3 })).error?.message).toBe("table_occupied");
    expect(await stateOf(table.id, inHours(0))).toBe("occupied");
    expect((await book(booking(table.id, inHours(0.5)))).error?.message).toBe("table_taken");
    expect(await stateOf(table.id, inHours(5))).toBe("free");

    const session = await serviceDb().from("table_sessions").select("id").eq("table_id", table.id).single();
    expect((await db.rpc("mark_billing", { p_session_id: session.data!.id })).error).toBeNull();
    const billing = await serviceDb().from("table_sessions").select("billing_at").eq("id", session.data!.id).single();
    expect(billing.data!.billing_at).not.toBeNull();
    expect((await db.rpc("close_table", { p_session_id: session.data!.id })).error).toBeNull();
    expect(await stateOf(table.id, inHours(0.5))).toBe("free");
  });

  it("are not needed for a dine-in order to take its table", async () => {
    const table = await newTable();
    const dish = await serviceDb().from("menu_items").select("id").eq("slug", "chicken-lollipop").single();
    const placed = await serviceDb().rpc("place_order", {
      p_order: { idempotency_key: randomUUID(), type: "dine_in", table_code: table.code, name: `${PREFIX} eater`, phone: PHONE },
      p_lines: [{ type: "dish", id: dish.data!.id, sizeId: null, addonIds: [], qty: 1 }],
    });
    expect(placed.error).toBeNull();
    // Not until the restaurant accepts it.
    expect(await stateOf(table.id, inHours(0))).toBe("free");
    const db = await signedInDb(cashier);
    await db.rpc("change_order_status", { p_order_id: (placed.data as { id: string }).id, p_to: "accepted" });
    expect(await stateOf(table.id, inHours(0))).toBe("occupied");
  });

  it("are the only ones who see bookings", async () => {
    const table = await newTable();
    const made = await booked(table.id, inHours(27));
    for (const db of [anonDb(), await signedInDb(kitchen)]) {
      expect((await db.from("reservations").select("id")).data ?? []).toEqual([]);
      expect((await db.from("table_sessions").select("id")).data ?? []).toEqual([]);
      expect((await db.rpc("change_reservation", { p_id: made.id, p_to: "confirmed" })).error).not.toBeNull();
      expect((await db.rpc("open_table", { p_table_id: table.id, p_guests: 1 })).error).not.toBeNull();
      expect((await db.rpc("table_availability", { p_starts: inHours(27), p_guests: 2 })).error).not.toBeNull();
      expect((await db.rpc("place_reservation", { p_booking: booking(table.id, inHours(60)) as never })).error).not.toBeNull();
    }
    expect(await statusOf(made.id)).toBe("pending");
    const db = await signedInDb(cashier);
    const write = await db.from("reservations").update({ status: "confirmed" }).eq("id", made.id).select();
    expect(write.data ?? []).toEqual([]);
    expect(await statusOf(made.id)).toBe("pending");
  });
});
