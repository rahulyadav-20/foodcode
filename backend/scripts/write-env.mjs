// Writes .env.local for the frontend and the backend from the running local
// Supabase. It never overwrites an existing file and never prints the keys.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const backend = new URL("..", import.meta.url);
const targets = {
  "frontend/.env.local": new URL("../frontend/.env.local", backend),
  "backend/.env.local": new URL(".env.local", backend),
};

const missing = Object.entries(targets).filter(([name, file]) => {
  if (!existsSync(file)) return true;
  console.log(`${name} already exists, so it was left as it is.`);
  return false;
});
if (missing.length === 0) process.exit(0);

const output = execFileSync("npx", ["supabase", "status", "-o", "env"], {
  cwd: fileURLToPath(backend),
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});
const values = Object.fromEntries(
  [...output.matchAll(/^([A-Z_]+)="(.*)"$/gm)].map(([, key, value]) => [key, value]),
);

const url = values.API_URL;
const publishable = values.PUBLISHABLE_KEY || values.ANON_KEY;
const secret = values.SECRET_KEY || values.SERVICE_ROLE_KEY;
if (!url || !publishable || !secret) {
  console.error("Could not read the keys. Is Supabase running? Try: npm run db:start");
  process.exit(1);
}

const contents = [
  `NEXT_PUBLIC_SUPABASE_URL=${url}`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
  `SUPABASE_SERVICE_ROLE_KEY=${secret}`,
  "",
].join("\n");

for (const [name, file] of missing) {
  writeFileSync(file, contents, { mode: 0o600 });
  console.log(`Wrote ${name} for the local database.`);
}
