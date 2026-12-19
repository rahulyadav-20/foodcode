/**
 * Puts a backup back into the database on this computer, replacing everything in
 * it. npm run restore -- backups/<name> --yes
 * The tables must already exist: npm run db:start applies the migrations.
 * It does not restore into an online database, and refuses while .env.local
 * points at one.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

import { adminClientFromEnv } from "./lib/admin-client";
import { BUCKETS, TYPES, database, inDatabase, onlineProject, root } from "./lib/backup";

const [name, confirm] = process.argv.slice(2);
const folder = resolve(root, name ?? "");

if (!name || !existsSync(join(folder, "data.sql"))) {
  console.error("Usage: npm run restore -- backups/<name> --yes");
  process.exit(1);
}
if (confirm !== "--yes") {
  console.error(`This REPLACES everything in ${database} with the backup. Add --yes to go ahead.`);
  process.exit(1);
}

async function main() {
  const db = adminClientFromEnv();
  // Carrying on would replace the laptop's data but send the photos online.
  if (onlineProject()) {
    console.error("The website uses an online database, and this only restores into the one on this computer.");
    console.error("Nothing was changed. To restore here, first put the laptop settings back (.env.laptop).");
    process.exit(1);
  }

  // One transaction: all of it goes in, or nothing changes. Triggers are off, so
  // nothing is charged, logged or counted a second time.
  const clear = `set session_replication_role = replica;
do $$ begin
  execute (select 'truncate auth.users, ' || string_agg(format('public.%I', tablename), ', ') || ' cascade'
           from pg_tables where schemaname = 'public');
end $$;
`;
  inDatabase(
    "psql",
    ["-q", "-v", "ON_ERROR_STOP=1", "--single-transaction"],
    Buffer.concat([Buffer.from(clear), readFileSync(join(folder, "data.sql"))]),
  );

  let files = 0;
  for (const bucket of BUCKETS) {
    const from = join(folder, "files", bucket);
    if (!existsSync(from)) continue;
    for (const entry of readdirSync(from, { recursive: true, encoding: "utf8" })) {
      const path = join(from, entry);
      if (!statSync(path).isFile()) continue;
      const { error } = await db.storage.from(bucket).upload(relative(from, path), readFileSync(path), {
        upsert: true,
        contentType: TYPES[extname(path).slice(1).toLowerCase()],
      });
      if (error) throw error;
      files += 1;
    }
  }

  console.log(`Restored ${name} into ${database} (${files} photos). Sign in again if the admin screen asks.`);
}

void main();
