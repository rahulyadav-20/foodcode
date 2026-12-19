/**
 * Saves the database on this computer, with its photos, into backups/.
 * npm run backup
 * A backup holds customers' details and staff logins: keep it private.
 * backups/ is never committed to Git.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { adminClientFromEnv } from "./lib/admin-client";
import { BUCKETS, inDatabase, root } from "./lib/backup";

const db = adminClientFromEnv();

/** Every file in a bucket, folders included. */
async function filesIn(bucket: string, folder = ""): Promise<string[]> {
  const found: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error) throw error;
    for (const entry of data) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      // A folder has no id of its own.
      found.push(...(entry.id ? [path] : await filesIn(bucket, path)));
    }
    if (data.length < 1000) return found;
  }
}

async function main() {
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).replace(/[: ]/g, "-");
  const folder = join(root, "backups", stamp);
  mkdirSync(folder, { recursive: true, mode: 0o700 });

  // Rows only: the tables themselves come from the migrations. Logins are in auth.
  const data = inDatabase("pg_dump", [
    "--data-only", "--column-inserts", "-t", "public.*", "-t", "auth.users", "-t", "auth.identities",
  ]);
  writeFileSync(join(folder, "data.sql"), data, { mode: 0o600 });

  let files = 0;
  for (const bucket of BUCKETS) {
    for (const path of await filesIn(bucket)) {
      const { data: file, error } = await db.storage.from(bucket).download(path);
      if (error) throw error;
      const target = join(folder, "files", bucket, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
      files += 1;
    }
  }

  console.log(`Backup made: backups/${stamp} (${Math.ceil(data.length / 1024)} KB of data, ${files} photos).`);
  console.log("It holds customers' details and staff logins. Keep it private, and keep a copy off this computer.");
}

void main();
