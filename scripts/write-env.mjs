// Writes .env.local for local development from the running Supabase.
// It never overwrites an existing file and never prints the keys.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log(".env.local already exists, so it was left as it is.");
  process.exit(0);
}

const output = execFileSync("npx", ["supabase", "status", "-o", "env"], {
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

writeFileSync(
  ".env.local",
  [
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
    `SUPABASE_SERVICE_ROLE_KEY=${secret}`,
    "",
  ].join("\n"),
  { mode: 0o600 },
);
console.log("Wrote .env.local for the local database.");
