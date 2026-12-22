/*
 * Counter orders taken while the internet is down. Each is kept on this device with the
 * same key the website would have used, so sending it later cannot make two orders
 * even if the first try did get through. Pure logic: the browser's storage is passed in.
 */

export type SavedOrder = {
  /** The key sent with the order: the website ignores a second order with a key it has seen. */
  id: string;
  /** A temporary number for the slip, such as OFF-3, until the website gives the real one. */
  number: string;
  billOnly: boolean;
  /** Exactly what the counter would have sent. */
  input: Record<string, unknown>;
  /** One line for the list: "2 items, Rs 640, Walk-in". */
  summary: string;
  at: number;
  /** The kitchen slip already came out of this device's printer. */
  kotPrinted: boolean;
  /** "attention": the website refused it, and a person must look. */
  state: "waiting" | "attention";
  message: string;
  tries: number;
};

export type Sent = { number: string; orderNo: number; at: number };

export type State = { orders: SavedOrder[]; recent: Sent[]; counter: number };

export type Store = { read(): string | null; write(text: string): void };

export const STORAGE_KEY = "fc-offline-orders";
const KEEP_RECENT = 5;
const MAX_SAVED = 200;
const EMPTY: State = { orders: [], recent: [], counter: 0 };

const isOrder = (value: unknown): value is SavedOrder => {
  const o = value as Partial<SavedOrder> | null;
  return (
    typeof o?.id === "string" &&
    typeof o.number === "string" &&
    typeof o.input === "object" &&
    o.input !== null &&
    typeof o.at === "number" &&
    (o.state === "waiting" || o.state === "attention")
  );
};

/** Whatever is stored, made safe. Anything that does not fit is dropped, never guessed at. */
export function readState(store: Store): State {
  try {
    const value = JSON.parse(store.read() ?? "null") as Partial<State> | null;
    if (!value) return EMPTY;
    return {
      orders: Array.isArray(value.orders) ? value.orders.filter(isOrder) : [],
      recent: Array.isArray(value.recent) ? value.recent.filter((s) => typeof s?.number === "string" && typeof s.orderNo === "number").slice(-KEEP_RECENT) : [],
      counter: Number.isInteger(value.counter) ? Math.max(0, value.counter as number) : 0,
    };
  } catch {
    return EMPTY;
  }
}

function write(store: Store, state: State) {
  store.write(JSON.stringify(state));
}

/** Keeps one more order. Returns it, with its temporary number, or null when there is no room. */
export function enqueue(
  store: Store,
  entry: Omit<SavedOrder, "number" | "state" | "message" | "tries" | "at"> & { at?: number },
): SavedOrder | null {
  const state = readState(store);
  if (state.orders.length >= MAX_SAVED) return null;
  // The same key twice is the same order, tapped twice.
  const existing = state.orders.find((order) => order.id === entry.id);
  if (existing) return existing;
  const counter = (state.counter % 999) + 1;
  const saved: SavedOrder = { ...entry, at: entry.at ?? Date.now(), number: `OFF-${counter}`, state: "waiting", message: "", tries: 0 };
  write(store, { ...state, counter, orders: [...state.orders, saved] });
  return saved;
}

export function removeOrder(store: Store, id: string) {
  const state = readState(store);
  write(store, { ...state, orders: state.orders.filter((order) => order.id !== id) });
}

/** Notes that the slip for an order came out of this device's printer. */
export function markPrinted(store: Store, id: string) {
  const state = readState(store);
  write(store, { ...state, orders: state.orders.map((o) => (o.id === id ? { ...o, kotPrinted: true } : o)) });
}

/** The "OFF-3 is now order #1131" notes have been read. */
export function clearRecent(store: Store) {
  write(store, { ...readState(store), recent: [] });
}

/** Puts an order the website refused back in line, to be tried again. */
export function retryOrder(store: Store, id: string) {
  const state = readState(store);
  write(store, { ...state, orders: state.orders.map((o) => (o.id === id ? { ...o, state: "waiting", message: "" } : o)) });
}

/** What goes to the website: the order, with a note that says where it came from. */
export function payloadFor(order: SavedOrder): Record<string, unknown> {
  const stamp = `Taken offline as ${order.number}${order.kotPrinted ? ", slip already printed" : ""}`;
  const note = [stamp, typeof order.input.note === "string" ? order.input.note : ""].filter(Boolean).join(". ");
  return { ...order.input, key: order.id, note: note.slice(0, 200), kotPrinted: order.kotPrinted };
}

export type Answer = { ok: true; orderNo: number } | { ok: false; message: string; signIn?: boolean };

export type SyncResult = {
  sent: number;
  /** Why it stopped before the end: the internet is still down, or the person must sign in again. */
  stopped: "network" | "signin" | null;
};

/**
 * Sends the waiting orders one at a time, oldest first. A thrown error means the website
 * could not be reached: stop and keep everything. A refusal is kept for a person to read.
 */
export async function syncAll(store: Store, send: (order: SavedOrder) => Promise<Answer>): Promise<SyncResult> {
  let sent = 0;
  for (const order of readState(store).orders.filter((o) => o.state === "waiting")) {
    let answer: Answer;
    try {
      answer = await send(order);
    } catch {
      const state = readState(store);
      write(store, { ...state, orders: state.orders.map((o) => (o.id === order.id ? { ...o, tries: o.tries + 1 } : o)) });
      return { sent, stopped: "network" };
    }
    const state = readState(store);
    if (answer.ok) {
      const recent = [...state.recent.filter((r) => r.number !== order.number), { number: order.number, orderNo: answer.orderNo, at: Date.now() }].slice(-KEEP_RECENT);
      write(store, { ...state, recent, orders: state.orders.filter((o) => o.id !== order.id) });
      sent += 1;
    } else if (answer.signIn) {
      return { sent, stopped: "signin" };
    } else {
      write(store, { ...state, orders: state.orders.map((o) => (o.id === order.id ? { ...o, state: "attention", message: answer.message } : o)) });
    }
  }
  return { sent, stopped: null };
}

/** Runs the work, or gives up after a while: a connection that hangs is as good as none. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
