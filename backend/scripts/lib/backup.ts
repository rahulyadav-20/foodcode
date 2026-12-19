import { execFileSync } from "node:child_process";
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
