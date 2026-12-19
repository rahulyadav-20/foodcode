// Order, booking and unsubscribe links are private, and are all made of these.
const TOKEN = /[0-9a-f]{8}-[0-9a-f-]{27}/gi;

/** What is kept about a server error: enough to find it, nothing about a person. */
export function errorRecord(error: unknown, path: string) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    // The query can hold anything.
    path: path.split("?")[0].replace(TOKEN, ":id").slice(0, 200),
    message: message
      .replace(TOKEN, ":id")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ":email")
      .replace(/\+?\d[\d -]{8,}\d/g, ":number")
      .slice(0, 500),
  };
}
