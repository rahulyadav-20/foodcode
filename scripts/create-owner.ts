/**
 * Creates an owner account. There is no public sign-up, so the first owner is
 * made here: npm run create-owner -- --email you@example.com --name "Your Name"
 * Set OWNER_PASSWORD to choose the password; otherwise one is generated.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

import { newStaffSchema } from "../src/lib/validation";
import { adminClientFromEnv } from "./lib/admin-client";

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });
  const generated = !process.env.OWNER_PASSWORD;
  const parsed = newStaffSchema.safeParse({
    email: values.email ?? "",
    fullName: values.name ?? "",
    role: "owner",
    password: process.env.OWNER_PASSWORD || randomBytes(15).toString("base64url"),
  });
  if (!parsed.success) {
    throw new Error(
      `${parsed.error.issues.map((issue) => issue.message).join(" ")}\n` +
        'Usage: npm run create-owner -- --email you@example.com --name "Your Name"',
    );
  }
  const { email, password, fullName } = parsed.data;

  const db = adminClientFromEnv();
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(created.error.message);

  const { error } = await db
    .from("staff")
    .insert({ id: created.data.user.id, email, full_name: fullName, role: "owner" });
  if (error) {
    await db.auth.admin.deleteUser(created.data.user.id);
    throw new Error(error.message);
  }

  console.log(`Owner account created for ${email}.`);
  if (generated) {
    console.log(`Password (shown only now, keep it safe): ${password}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
