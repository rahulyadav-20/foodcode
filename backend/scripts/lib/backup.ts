import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The local Supabase database. Set SUPABASE_PROJECT to act on another one. */
export const database = `supabase_db_${process.env.SUPABASE_PROJECT || "foodcode"}`;

export const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Menu photos and payment screenshots. */
export const BUCKETS = ["menu-photos", "payment-proofs"] as const;

export const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Runs a Postgres program inside the database container. */
export const inDatabase = (program: string, args: string[], input?: Buffer) =>
  execFileSync("docker", ["exec", "-i", database, program, "-U", "supabase_admin", "-d", "postgres", ...args], {
    input,
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 1024 * 1024 * 1024,
  });

/**
 * The online project the settings point at, or null when they point at this
 * computer. Named from the address, so data and photos always come from one place.
 */
export function onlineProject(): string | null {
  const { hostname } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  if (hostname === "127.0.0.1" || hostname === "localhost") return null;
  if (!hostname.endsWith(".supabase.co")) {
    throw new Error(`${hostname} is neither this computer nor a Supabase project. Use that server's own backups.`);
  }
  return hostname.split(".")[0];
}

/** Runs the Supabase tool. It uses the sign-in from "npx supabase login". */
export const supabaseTool = (args: string[]) =>
  execFileSync("npx", ["supabase", ...args], {
    cwd: join(root, "backend"),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1024 * 1024 * 1024,
  });

/**
 * An online export without psql's own commands and without the counters of
 * Supabase's sign-in tables, which only Supabase may set.
 */
export const withoutOnlineOnlyLines = (data: string) =>
  data
    .split("\n")
    .filter((line) => !line.startsWith("\\") && !/^SELECT pg_catalog\.setval\('"?auth"?\./.test(line))
    .join("\n");
