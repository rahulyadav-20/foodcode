import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";
import { rupeesToPaise } from "@/lib/money";
import { PLATE_KINDS } from "@/lib/plate-art";

const requiredText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} can have at most ${max} characters.`);

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} can have at most ${max} characters.`)
    .default("")
    .transform((value) => value || null);

const price = ({ allowZero }: { allowZero: boolean }) =>
  z.string().transform((value, ctx) => {
    const paise = rupeesToPaise(value);
    if (paise === null || paise > 10_000_000 || (!allowZero && paise === 0)) {
      ctx.addIssue({ code: "custom", message: "Enter a price in rupees, such as 320 or 320.50." });
      return z.NEVER;
    }
    return paise;
  });

const sortOrder = z.coerce
  .number({ error: "Enter a number." })
  .int("Enter a whole number.")
  .min(0, "Enter 0 or more.")
  .max(9999, "Enter 9999 or less.");

/** An unticked checkbox sends nothing at all. */
const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on" || value === "true");

export const idSchema = z.uuid("This entry is not valid. Refresh the page and try again.");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter your email address.")),
  password: z.string().min(1, "Enter your password.").max(72),
});

export const categorySchema = z.object({
  name: requiredText("Name", 60),
  sortOrder,
  isActive: checkbox,
});

export const dishSchema = z.object({
  name: requiredText("Name", 80),
  categoryId: z.uuid("Choose a category."),
  description: z.string().trim().max(400, "Description can have at most 400 characters."),
  price: price({ allowZero: false }),
  diet: z.enum(["veg", "non_veg"], { error: "Choose veg or non-veg." }),
  tag: optionalText("Label", 30),
  plate: z.enum(PLATE_KINDS, { error: "Choose a drawing." }),
  sortOrder,
  isActive: checkbox,
});

export const optionSchema = z
  .object({
    kind: z.enum(["size", "addon"]),
    name: requiredText("Name", 60),
    price: price({ allowZero: true }),
    isAvailable: checkbox,
  })
  .refine((option) => option.kind !== "size" || option.price > 0, {
    path: ["price"],
    message: "A size needs its full price.",
  });

export const feastSchema = z.object({
  name: requiredText("Name", 80),
  serves: z.string().trim().max(40, "Serves can have at most 40 characters."),
  includes: z
    .string()
    .transform((value) =>
      value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(z.string().max(80, "Each line can have at most 80 characters."))
        .max(10, "Use at most 10 lines."),
    ),
  price: price({ allowZero: false }),
  tag: optionalText("Label", 30),
  sortOrder,
  isActive: checkbox,
  isSoldOut: checkbox,
  items: z
    .array(
      z.object({
        item_id: z.uuid("Choose a dish."),
        quantity: z.coerce.number().int().min(1, "Quantity starts at 1.").max(20, "At most 20."),
      }),
    )
    .min(1, "Add at least one dish.")
    .refine((items) => new Set(items.map((i) => i.item_id)).size === items.length, {
      message: "A dish is listed twice. Change its quantity instead.",
    }),
});

const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.");

export const newStaffSchema = z.object({
  fullName: requiredText("Name", 80),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  role: z.enum(ROLES, { error: "Choose a role." }),
  password,
});

export const staffUpdateSchema = z.object({
  fullName: requiredText("Name", 80),
  role: z.enum(ROLES, { error: "Choose a role." }),
  isActive: checkbox,
});

export const passwordSchema = z.object({ password });
