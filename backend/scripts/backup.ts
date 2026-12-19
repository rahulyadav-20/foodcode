/**
 * Saves the database the website uses, with its photos, into backups/.
 * npm run backup
 * For the online database this needs "npx supabase login" and Docker running.
 * A backup holds customers' details and staff logins: keep it private.
 * backups/ is never committed to Git.
 */
import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { adminClientFromEnv } from "./lib/admin-client";
import { BUCKETS, withoutOnlineOnlyLines, inDatabase, onlineProject, root, supabaseTool } from "./lib/backup";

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

/** Rows of the online database: the website's tables, and the logins. */
function onlineData(project: string, file: string) {
  const remote = `--remote=${project}`;
  const answer = supabaseTool([
    "db", "query", remote, "--read-only", "-o", "json",
    "select string_agg(format('%I.%I', schemaname, tablename), ',') as other from pg_tables where schemaname = 'auth' and tablename not in ('users', 'identities')",
  ]);
  const parsed = JSON.parse(answer.slice(answer.search(/[[{]/)));
  const other: string = (Array.isArray(parsed) ? parsed : parsed.rows)[0].other;
  supabaseTool(["db", "dump", remote, "--data-only", "-s", "public,auth", "-x", other, "-f", file]);
  writeFileSync(file, withoutOnlineOnlyLines(readFileSync(file, "utf8")), { mode: 0o600 });
}

async function main() {
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).replace(/[: ]/g, "-");
  const folder = join(root, "backups", stamp);
  mkdirSync(folder, { recursive: true, mode: 0o700 });

  // Rows only: the tables themselves come from the migrations. Logins are in auth.
  const file = join(folder, "data.sql");
  const project = onlineProject();
  if (project) {
    onlineData(project, file);
    chmodSync(file, 0o600);
  } else {
    const rows = inDatabase("pg_dump", [
      "--data-only", "--column-inserts", "-t", "public.*", "-t", "auth.users", "-t", "auth.identities",
    ]);
    writeFileSync(file, rows, { mode: 0o600 });
  }
  const size = statSync(file).size;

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

  console.log(`Backup made of the ${project ? "online" : "laptop"} database: backups/${stamp} (${Math.ceil(size / 1024)} KB of data, ${files} photos).`);
  console.log("It holds customers' details and staff logins. Keep it private, and keep a copy off this computer.");
}

void main();
