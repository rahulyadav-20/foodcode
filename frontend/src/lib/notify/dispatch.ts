/**
 * Sends the messages waiting in the database. Sending is separate from ordering:
 * whatever goes wrong here, the order stays as it is.
 */
export type Message = { id: number; channel: string; recipient: string; body: string; attempts: number };

export type Sender = {
  /** True when messages are only written down, not really sent. */
  testMode: boolean;
  send(message: Message): Promise<void>;
};

export type Outbox = {
  claim(): Promise<Message[]>;
  update(id: number, change: { status: "queued" | "sent" | "failed"; error: string | null; test_mode: boolean; locked_at: null; sent_at: string | null }): Promise<void>;
};

export const MAX_ATTEMPTS = 3;

/**
 * Nothing leaves the computer. A real SMS or email service replaces this once
 * its keys and approved message templates exist.
 */
export const testSender: Sender = { testMode: true, send: async () => {} };

export async function dispatch(outbox: Outbox, sender: Sender): Promise<void> {
  for (const message of await outbox.claim()) {
    const done = { test_mode: sender.testMode, locked_at: null };
    try {
      await sender.send(message);
      await outbox.update(message.id, { ...done, status: "sent", error: null, sent_at: new Date().toISOString() });
    } catch (problem) {
      await outbox.update(message.id, {
        ...done,
        // It is tried again later, up to the limit.
        status: message.attempts >= MAX_ATTEMPTS ? "failed" : "queued",
        error: problem instanceof Error ? problem.message.slice(0, 200) : "Could not be sent",
        sent_at: null,
      });
    }
  }
}
