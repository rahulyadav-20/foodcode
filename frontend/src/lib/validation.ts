import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";
import { EXPENSE_CATEGORIES, parseQuantity } from "@/lib/inventory";
import { rupeesToPaise } from "@/lib/money";
import { normalisePhone } from "@/lib/phone";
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

/** An empty box means "none"; anything else must be a real number. */
const optionalMobile = z.string().transform((value, ctx) => {
  if (!value.trim()) return null;
  const phone = normalisePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Enter a 10-digit mobile number." });
    return z.NEVER;
  }
  return phone;
});

const time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Enter a time such as 12:00.");

/** Details shown on the website. An empty box means "not given yet". */
export const websiteDetailsSchema = z
  .object({
    address: optionalText("Address", 300),
    phone: optionalText("Phone", 20).refine(
      (value) => value === null || /^\+?[0-9 ()-]{7,20}$/.test(value),
      "Enter a phone number using digits, spaces, + or -.",
    ),
    email: z
      .string()
      .trim()
      .transform((value) => value || null)
      .refine((value) => value === null || z.email().safeParse(value).success, "Enter a valid email address."),
    seatingNote: optionalText("Seating note", 200),
    whatsapp: optionalMobile,
    pincodes: z
      .string()
      .transform((value) => [...new Set(value.split(/[\s,]+/).filter(Boolean))])
      .pipe(z.array(z.string().regex(/^[1-9]\d{5}$/, "Each PIN code has 6 digits.")).max(50, "At most 50 PIN codes.")),
    deliveryCharge: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    open: time,
    close: time,
    bookingMinutes: z.coerce
      .number({ error: "Enter a number." })
      .int("Enter a whole number of minutes.")
      .min(30, "At least 30 minutes.")
      .max(480, "At most 8 hours."),
  })
  .refine((details) => Boolean(details.open) === Boolean(details.close), {
    path: ["close"],
    message: "Give both times, or neither.",
  });

export const offerSchema = z.object({
  title: requiredText("Title", 80),
  body: z.string().trim().max(300, "Details can have at most 300 characters."),
  sortOrder,
  isActive: checkbox,
});

const mobile = z.string().transform((value, ctx) => {
  const phone = normalisePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Enter a 10-digit mobile number." });
    return z.NEVER;
  }
  return phone;
});

const orderLines = z
  .array(
    z.discriminatedUnion("type", [
      z.object({
        type: z.literal("dish"),
        id: z.uuid(),
        sizeId: z.uuid().nullable(),
        addonIds: z.array(z.uuid()).max(10),
        qty: z.number().int().min(1).max(20),
      }),
      z.object({ type: z.literal("feast"), id: z.uuid(), qty: z.number().int().min(1).max(20) }),
    ]),
  )
  .min(1, "Your list is empty.")
  .max(40, "That is too many different dishes for one order.");

/** Anything else the browser sends, such as a price, is dropped. */
export const webOrderSchema = z.object({
  key: z.uuid(),
  type: z.enum(["dine_in", "takeaway", "delivery"]),
  tableId: z.uuid().nullable(),
  name: requiredText("Name", 60),
  phone: mobile,
  note: z.string().trim().max(200, "The note can have at most 200 characters."),
  marketing: z.boolean(),
  coupon: z.string().trim().toUpperCase().max(20, "That code is too long.").default(""),
  lines: orderLines,
});

export const posOrderSchema = z
  .object({
    key: z.uuid(),
    kind: z.enum(["walk_in", "phone", "table"]),
    tableId: z.uuid().nullable(),
    name: z.string().trim().max(60, "Name can have at most 60 characters."),
    phone: optionalMobile,
    note: z.string().trim().max(200, "The note can have at most 200 characters."),
    discount: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    paid: z.boolean(),
    coupon: z.string().trim().toUpperCase().max(20, "That code is too long.").default(""),
    points: z.coerce.number().int().min(0).max(1_000_000).default(0),
    lines: orderLines,
  })
  .refine((order) => order.kind !== "phone" || order.phone, {
    path: ["phone"],
    message: "A phone order needs the caller's number.",
  })
  .refine((order) => order.kind !== "table" || order.tableId, {
    path: ["tableId"],
    message: "Choose the table.",
  });

export const tableSchema = z.object({
  name: requiredText("Name", 30),
  seats: z.coerce.number({ error: "Enter a number." }).int("Enter a whole number.").min(1, "At least 1.").max(20, "At most 20."),
  floorX: z.coerce.number().int().min(1).max(4).default(1),
  floorY: z.coerce.number().int().min(1).max(6).default(1),
  isActive: checkbox,
});

export const riderSchema = z.object({
  riderName: requiredText("Rider name", 60),
  riderPhone: mobile,
});

export const orderMoveSchema = z.object({
  id: idSchema,
  to: z.enum(["accepted", "preparing", "ready", "out_for_delivery", "completed", "rejected", "cancelled"]),
  reason: z.string().trim().max(200, "The reason can have at most 200 characters.").default(""),
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const slot = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");
const guests = z.coerce.number({ error: "Enter the number of guests." }).int().min(1, "At least 1 guest.").max(20, "At most 20 guests.");

export const slotSchema = z.object({ date: day, time: slot, guests });

const bookingFields = {
  key: z.uuid(),
  date: day,
  time: slot,
  guests,
  tableId: z.uuid("Choose a table."),
  name: requiredText("Name", 60),
  phone: mobile,
  requests: z.string().trim().max(300, "Requests can have at most 300 characters."),
  occasion: z.string().trim().max(40),
};

export const webBookingSchema = z.object({ ...bookingFields, marketing: z.boolean() });
export const staffBookingSchema = z.object(bookingFields);

export const bookingMoveSchema = z.object({
  id: idSchema,
  to: z.enum(["confirmed", "arrived", "completed", "cancelled", "no_show"]),
  reason: z.string().trim().max(200, "The reason can have at most 200 characters.").default(""),
});

export const seatSchema = z.object({ tableId: idSchema, guests });

// ---------------------------------------------------------------- inventory

const quantity = (label: string, { allowZero }: { allowZero: boolean }) =>
  z.string().transform((value, ctx) => {
    const number = parseQuantity(value);
    if (number === null || (!allowZero && number === 0)) {
      ctx.addIssue({ code: "custom", message: `Enter ${label}, such as 5 or 2.5.` });
      return z.NEVER;
    }
    return number;
  });

export const ingredientSchema = z.object({
  name: requiredText("Name", 60),
  unit: z.enum(["kg", "litre", "piece"], { error: "Choose how it is measured." }),
  /** In kg, litres or pieces, as typed. */
  lowStock: z.string().transform((value) => value.trim() || "0").pipe(quantity("a quantity", { allowZero: true })),
  isActive: checkbox,
});

export const supplierSchema = z.object({
  name: requiredText("Name", 80),
  phone: optionalMobile,
  note: z.string().trim().max(200, "The note can have at most 200 characters.").default(""),
});

export const purchaseSchema = z.object({
  key: z.uuid(),
  supplierId: z.uuid().nullable(),
  boughtOn: day,
  note: z.string().trim().max(200, "The note can have at most 200 characters."),
  lines: z
    .array(
      z.object({
        ingredientId: z.uuid("Choose an ingredient."),
        quantity: quantity("how much was bought", { allowZero: false }),
        cost: price({ allowZero: true }),
      }),
    )
    .min(1, "Add at least one ingredient.")
    .max(50),
});

export const wastageSchema = z.object({
  key: z.uuid(),
  ingredientId: z.uuid("Choose an ingredient."),
  quantity: quantity("how much was wasted", { allowZero: false }),
  reason: requiredText("Reason", 200),
});

export const expenseSchema = z.object({
  key: z.uuid(),
  spentOn: day,
  category: z.enum(EXPENSE_CATEGORIES, { error: "Choose a category." }),
  amount: price({ allowZero: false }),
  note: z.string().trim().max(200, "The note can have at most 200 characters."),
});

// ---------------------------------------------------------------- growth

const optionalDay = z.union([z.literal("").transform(() => null), day]);
const optionalCount = z
  .string()
  .trim()
  .regex(/^\d{0,6}$/, "Enter a whole number.")
  .transform((value) => (value ? Number(value) || null : null));

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers, with no spaces."),
    kind: z.enum(["percent", "amount"]),
    value: z.string().trim(),
    minOrder: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    maxOff: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    startsOn: optionalDay,
    endsOn: optionalDay,
    maxUses: optionalCount,
    oncePerPhone: checkbox,
  })
  .transform((coupon, ctx) => {
    // A percentage, or rupees kept as paise.
    const value = coupon.kind === "percent" ? (/^\d{1,3}$/.test(coupon.value) ? Number(coupon.value) : 0) : rupeesToPaise(coupon.value);
    if (!value || (coupon.kind === "percent" && value > 100)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: coupon.kind === "percent" ? "Enter a percentage from 1 to 100." : "Enter an amount in rupees.",
      });
      return z.NEVER;
    }
    if (coupon.startsOn && coupon.endsOn && coupon.endsOn < coupon.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The last day is before the first." });
      return z.NEVER;
    }
    return { ...coupon, value };
  });

const whole = (label: string, min: number, max: number) =>
  z.coerce.number({ error: "Enter a number." }).int("Enter a whole number.").min(min, `${label}: at least ${min}.`).max(max, `${label}: at most ${max}.`);

export const loyaltySchema = z.object({
  enabled: checkbox,
  pointsPer100: whole("Points", 0, 100),
  pointValue: price({ allowZero: false }),
  minPoints: whole("Smallest use", 1, 100000),
});

export const campaignSchema = z.object({
  title: requiredText("Title", 80),
  message: requiredText("Message", 600),
});

export const feedbackSchema = z.object({
  token: z.uuid(),
  rating: whole("Rating", 1, 5),
  comment: z.string().trim().max(500, "Please keep it to 500 characters."),
});

export const phoneCodeSchema = z.object({ phone: mobile, code: z.string().trim().regex(/^\d{6}$/, "Enter the 6 digits.") });
export const mobileSchema = mobile;
