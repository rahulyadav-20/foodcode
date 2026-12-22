import { describe, expect, it } from "vitest";

import { clearRecent, enqueue, markPrinted, payloadFor, readState, removeOrder, retryOrder, syncAll, withTimeout, type Answer, type SavedOrder, type Store } from "@/lib/offline/queue";

const memory = (): Store & { text: string | null } => ({
  text: null,
  read() {
    return this.text;
  },
  write(text) {
    this.text = text;
  },
});

const entry = (id: string, extra: Partial<SavedOrder> = {}) => ({
  id,
  billOnly: false,
  input: { key: id, kind: "walk_in", note: "less spicy", lines: [] },
  summary: "2 items, Rs 640, Walk-in",
  at: 1,
  kotPrinted: false,
  ...extra,
});

describe("saved orders", () => {
  it("keeps orders in order, with temporary numbers", () => {
    const store = memory();
    expect(enqueue(store, entry("a"))?.number).toBe("OFF-1");
    expect(enqueue(store, entry("b"))?.number).toBe("OFF-2");
    expect(readState(store).orders.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("the same key twice is one order", () => {
    const store = memory();
    enqueue(store, entry("a"));
    const again = enqueue(store, entry("a"));
    expect(again?.number).toBe("OFF-1");
    expect(readState(store).orders).toHaveLength(1);
  });

  it("numbers go on after orders are sent, and start again after 999", () => {
    const store = memory();
    enqueue(store, entry("a"));
    removeOrder(store, "a");
    expect(enqueue(store, entry("b"))?.number).toBe("OFF-2");
    store.write(JSON.stringify({ ...readState(store), counter: 999 }));
    expect(enqueue(store, entry("c"))?.number).toBe("OFF-1");
  });

  it("stops keeping orders when there are too many", () => {
    const store = memory();
    for (let i = 0; i < 200; i++) expect(enqueue(store, entry(`k${i}`))).not.toBeNull();
    expect(enqueue(store, entry("one-more"))).toBeNull();
  });

  it("ignores damaged storage", () => {
    const store = memory();
    store.write("{not json");
    expect(readState(store)).toEqual({ orders: [], recent: [], counter: 0 });
    store.write(JSON.stringify({ orders: [{ id: 1 }, "x", null], counter: "many" }));
    expect(readState(store)).toEqual({ orders: [], recent: [], counter: 0 });
  });

  it("sends with the saved key and a note that says where it came from", () => {
    const store = memory();
    const saved = enqueue(store, entry("a", { kotPrinted: true }))!;
    const payload = payloadFor(saved);
    expect(payload).toMatchObject({ key: "a", kotPrinted: true });
    expect(payload.note).toBe("Taken offline as OFF-1, slip already printed. less spicy");
    expect(payloadFor({ ...saved, kotPrinted: false, input: { ...saved.input, note: "" } }).note).toBe("Taken offline as OFF-1");
    expect(String(payloadFor({ ...saved, input: { ...saved.input, note: "x".repeat(300) } }).note)).toHaveLength(200);
  });
});

describe("sending them when the internet is back", () => {
  const ok = (orderNo: number): Answer => ({ ok: true, orderNo });

  it("sends oldest first, removes what was sent, and remembers the real numbers", async () => {
    const store = memory();
    enqueue(store, entry("a"));
    enqueue(store, entry("b"));
    const seen: string[] = [];
    const result = await syncAll(store, async (o) => {
      seen.push(o.id);
      return ok(o.id === "a" ? 1131 : 1132);
    });
    expect(seen).toEqual(["a", "b"]);
    expect(result).toEqual({ sent: 2, stopped: null });
    const state = readState(store);
    expect(state.orders).toEqual([]);
    expect(state.recent.map((r) => [r.number, r.orderNo])).toEqual([["OFF-1", 1131], ["OFF-2", 1132]]);
  });

  it("stops at the first one the website cannot be reached for, and keeps all of them", async () => {
    const store = memory();
    enqueue(store, entry("a"));
    enqueue(store, entry("b"));
    const result = await syncAll(store, async () => {
      throw new Error("Failed to fetch");
    });
    expect(result).toEqual({ sent: 0, stopped: "network" });
    const state = readState(store);
    expect(state.orders.map((o) => [o.id, o.state, o.tries])).toEqual([["a", "waiting", 1], ["b", "waiting", 0]]);
  });

  it("an order the website refuses is set aside with its reason, and the rest go on", async () => {
    const store = memory();
    enqueue(store, entry("a"));
    enqueue(store, entry("b"));
    const result = await syncAll(store, async (o) => (o.id === "a" ? { ok: false, message: "Veg Soup is sold out." } : ok(7)));
    expect(result).toEqual({ sent: 1, stopped: null });
    const state = readState(store);
    expect(state.orders).toHaveLength(1);
    expect(state.orders[0]).toMatchObject({ id: "a", state: "attention", message: "Veg Soup is sold out." });
    // Set aside means it is not tried again by itself.
    let calls = 0;
    await syncAll(store, async () => {
      calls++;
      return ok(8);
    });
    expect(calls).toBe(0);
    retryOrder(store, "a");
    await syncAll(store, async () => ok(8));
    expect(readState(store).orders).toEqual([]);
  });

  it("stops when the person has to sign in again, and keeps the order waiting", async () => {
    const store = memory();
    enqueue(store, entry("a"));
    const result = await syncAll(store, async () => ({ ok: false, message: "No.", signIn: true }));
    expect(result).toEqual({ sent: 0, stopped: "signin" });
    expect(readState(store).orders[0].state).toBe("waiting");
  });
});

describe("a connection that hangs", () => {
  it("gives up after the time, and passes on what came back in time", async () => {
    await expect(withTimeout(new Promise(() => undefined), 20)).rejects.toThrow("timeout");
    await expect(withTimeout(Promise.resolve(5), 50)).resolves.toBe(5);
    await expect(withTimeout(Promise.reject(new Error("down")), 50)).rejects.toThrow("down");
  });
});

describe("small changes to saved orders", () => {
  it("notes that the slip was printed, and that goes to the website", () => {
    const store = memory();
    enqueue(store, entry("a"));
    markPrinted(store, "a");
    const order = readState(store).orders[0];
    expect(order.kotPrinted).toBe(true);
    expect(payloadFor(order)).toMatchObject({ kotPrinted: true });
  });

  it("clears the notes about sent orders and keeps the saved ones", async () => {
    const store = memory();
    enqueue(store, entry("a"));
    enqueue(store, entry("b"));
    await syncAll(store, async (order) => (order.id === "a" ? { ok: true, orderNo: 7 } : { ok: false, message: "no" }));
    expect(readState(store).recent).toHaveLength(1);
    clearRecent(store);
    const state = readState(store);
    expect(state.recent).toEqual([]);
    expect(state.orders.map((o) => o.id)).toEqual(["b"]);
  });
});
