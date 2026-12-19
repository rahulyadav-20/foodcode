/**
 * Creates an owner account. There is no public sign-up, so the first owner is
 * made here: npm run create-owner -- --email you@gmail.com --name "Your Name"
 * Add --phone 98XXXXXXXX to sign in with a mobile number too.
 * Set OWNER_PASSWORD to choose the password; otherwise one is generated.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

import { z } from "zod";

import { adminClientFromEnv } from "./lib/admin-client";

const ownerSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address."))
    .refine((email) => email.endsWith("@gmail.com"), "Use a Gmail address, ending in @gmail.com."),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s().-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0)/, ""))
    .pipe(z.string().regex(/^([6-9]\d{9})?$/, "Enter a 10-digit mobile number."))
    .transform((digits) => (digits ? `+91${digits}` : null)),
  password: z.string().min(10, "Use at least 10 characters.").max(72),
});

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" }, phone: { type: "string" } },
  });
  const generated = !process.env.OWNER_PASSWORD;
  const parsed = ownerSchema.safeParse({
    email: values.email ?? "",
    fullName: values.name ?? "",
    phone: values.phone ?? "",
    password: process.env.OWNER_PASSWORD || randomBytes(15).toString("base64url"),
  });
  if (!parsed.success) {
    throw new Error(
      `${parsed.error.issues.map((issue) => issue.message).join(" ")}\n` +
        'Usage: npm run create-owner -- --email you@gmail.com --name "Your Name" [--phone 98XXXXXXXX]',
    );
  }
  const { email, password, fullName, phone } = parsed.data;

  const db = adminClientFromEnv();
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(created.error.message);

  const { error } = await db
    .from("staff")
    .insert({ id: created.data.user.id, email, phone, full_name: fullName, role: "owner" });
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
