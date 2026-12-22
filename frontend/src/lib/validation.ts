import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";
import { EXPENSE_CATEGORIES, parseQuantity } from "@/lib/inventory";
import { isPinCode } from "@/lib/delivery";
import { rupeesToPaise } from "@/lib/money";
import { isApp } from "@/lib/orders/status";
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

/** Staff sign in with whichever they remember: their email or their mobile number. */
export const loginSchema = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value, ctx) => {
      if (z.email().safeParse(value).success) return { email: value, phone: null };
      const phone = normalisePhone(value);
      if (phone) return { email: null, phone };
      ctx.addIssue({ code: "custom", message: "Enter your Gmail or 10-digit mobile number." });
      return z.NEVER;
    }),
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

const emailAddress = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

/** New logins, and changed ones, must be Gmail. Older ones keep working. */
export const isGmail = (email: string) => email.endsWith("@gmail.com");
export const GMAIL_ONLY = "Use a Gmail address, ending in @gmail.com.";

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

const mobile = z.string().transform((value, ctx) => {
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
    open: time,
    close: time,
    enforceHours: checkbox,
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

export const newStaffSchema = z.object({
  fullName: requiredText("Name", 80),
  email: emailAddress.refine(isGmail, GMAIL_ONLY),
  phone: mobile,
  role: z.enum(ROLES, { error: "Choose a role." }),
  password,
});

export const staffDetailsSchema = z.object({
  fullName: requiredText("Name", 80),
  // Not held to Gmail here: saving an older login must not force a new address.
  email: emailAddress,
  phone: optionalMobile,
});

/** Read only for someone else's row: your own role and access are not yours to change. */
export const staffAccessSchema = z.object({
  role: z.enum(ROLES, { error: "Choose a role." }),
  isActive: checkbox,
});

export const customerSchema = z.object({
  id: idSchema,
  allergies: z.string().trim().max(200, "Allergies can have at most 200 characters."),
  notes: z.string().trim().max(500, "Notes can have at most 500 characters."),
});

export const offerSchema = z.object({
  title: requiredText("Title", 80),
  body: z.string().trim().max(300, "Details can have at most 300 characters."),
  sortOrder,
  isActive: checkbox,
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
export const webOrderSchema = z
  .object({
    key: z.uuid(),
    type: z.enum(["dine_in", "takeaway", "delivery"]),
    tableId: z.uuid().nullable(),
    name: requiredText("Name", 60),
    phone: mobile,
    note: z.string().trim().max(200, "The note can have at most 200 characters."),
    marketing: z.boolean(),
    coupon: z.string().trim().toUpperCase().max(20, "That code is too long.").default(""),
    payment: z.enum(["shop", "upi"]).default("shop"),
    /** Ordered with the WhatsApp button. */
    whatsapp: z.boolean().default(false),
    address: z.string().trim().max(300, "The address can have at most 300 characters.").default(""),
    /** Either the PIN code or the location shows we deliver there. */
    pincode: z.string().trim().max(10).default(""),
    /** Where the customer is, from their phone: needed for directions. */
    lat: z.number().min(-90).max(90).nullable().default(null),
    lng: z.number().min(-180).max(180).nullable().default(null),
    lines: orderLines,
  })
  .superRefine((order, ctx) => {
    if (order.type !== "delivery") return;
    if (order.address.length < 5) ctx.addIssue({ code: "custom", path: ["address"], message: "Enter your full address." });
    if (order.pincode && !isPinCode(order.pincode)) {
      ctx.addIssue({ code: "custom", path: ["pincode"], message: "Enter the 6-digit PIN code." });
    }
    if (order.lat === null || order.lng === null) {
      ctx.addIssue({ code: "custom", path: ["location"], message: "Press “Share my location” so we can deliver to you." });
    }
  });

export const posOrderSchema = z
  .object({
    key: z.uuid(),
    kind: z.enum(["walk_in", "phone", "table", "swiggy", "zomato", "toing"]),
    /** The order's number in the delivery app. */
    appRef: z.string().trim().max(40, "The order number can have at most 40 characters.").default(""),
    /** The order value the app shows: what its customer paid. */
    appTotal: z
      .string()
      .default("")
      .transform((value, ctx) => {
        if (!value.trim()) return null;
        const paise = rupeesToPaise(value);
        if (!paise || paise > 10_000_000) {
          ctx.addIssue({ code: "custom", message: "Enter the order value in rupees, such as 325.25." });
          return z.NEVER;
        }
        return paise;
      }),
    tableId: z.uuid().nullable(),
    name: z.string().trim().max(60, "Name can have at most 60 characters."),
    phone: optionalMobile,
    note: z.string().trim().max(200, "The note can have at most 200 characters."),
    discount: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    paid: z.boolean(),
    coupon: z.string().trim().toUpperCase().max(20, "That code is too long.").default(""),
    points: z.coerce.number().int().min(0).max(1_000_000).default(0),
    /** An order taken without internet whose kitchen slip already came out of the counter's printer. */
    kotPrinted: z.boolean().default(false),
    lines: orderLines,
  })
  .refine((order) => order.kind !== "phone" || order.phone, {
    path: ["phone"],
    message: "A phone order needs the caller's number.",
  })
  .refine((order) => order.kind !== "table" || order.tableId, {
    path: ["tableId"],
    message: "Choose the table.",
  })
  .refine((order) => !isApp(order.kind) || order.appRef, {
    path: ["appRef"],
    message: "Enter the order number from the app.",
  })
  .refine((order) => !isApp(order.kind) || order.appTotal !== null, {
    path: ["appTotal"],
    message: "Enter the order value shown in the app.",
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

/** A rider with a login, or an empty choice: whoever picks it up. */
export const riderLoginSchema = z.object({
  riderId: z.union([z.literal(""), idSchema]),
});

export const riderMoveSchema = z.object({
  id: idSchema,
  to: z.enum(["out_for_delivery", "completed"]),
});

/** The kitchen's two buttons: five minutes less or more. */
export const cookTimeSchema = z.object({
  id: idSchema,
  by: z.enum(["-5", "5"]).transform(Number),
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

// ---------------------------------------------------------------- payments and settings

export const utrSchema = z.object({
  token: z.uuid(),
  utr: z.string().transform((value) => value.replace(/\s/g, "")).pipe(z.string().regex(/^\d{12}$/, "The UTR number has 12 digits.")),
});

const payMethod = z.enum(["cash", "upi"], { error: "Choose cash or UPI." });
const optionalUtr = z
  .string()
  .default("")
  .transform((value) => value.replace(/\s/g, ""))
  .refine((value) => value === "" || /^\d{12}$/.test(value), "The UTR number has 12 digits.");

export const partPaymentSchema = z.object({
  id: idSchema,
  method: payMethod,
  amount: price({ allowZero: false }),
  utr: optionalUtr,
});

export const refundSchema = z.object({
  id: idSchema,
  key: z.uuid(),
  method: payMethod,
  amount: price({ allowZero: false }),
  reference: z.string().trim().max(60, "The reference can have at most 60 characters."),
  reason: requiredText("Reason", 200),
});

export const closingSchema = z.object({
  day,
  counted: price({ allowZero: true }),
  note: z.string().trim().max(200, "The note can have at most 200 characters."),
});

export const upiSettingsSchema = z
  .object({
    vpa: z
      .string()
      .trim()
      .max(80)
      .refine((value) => value === "" || /^[\w.-]{2,}@[A-Za-z][A-Za-z0-9.-]*$/.test(value), "A UPI ID looks like name@bank."),
    payee: z.string().trim().max(60, "The name can have at most 60 characters."),
  })
  .refine((value) => Boolean(value.vpa) === Boolean(value.payee), {
    path: ["payee"],
    message: "Give both the UPI ID and the account name, or neither.",
  });

export const billSettingsSchema = z.object({
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(value), "A GSTIN has 15 letters and digits."),
  fssai: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{14}$/.test(value), "An FSSAI number has 14 digits."),
  gstRate: z.coerce.number({ error: "Enter a number." }).min(0, "0 or more.").max(28, "At most 28."),
  gstIncluded: checkbox,
  printerWidth: z.enum(["58", "80"], { error: "Choose the paper width." }),
});

/** "26" or "17.5" percent, kept in hundredths of a percent. */
const percent = (label: string) =>
  z.string().transform((value, ctx) => {
    const text = value.trim();
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(text) || Number(text) > 100) {
      ctx.addIssue({ code: "custom", message: `${label}: enter a percent from 0 to 100, such as 26 or 2.5.` });
      return z.NEVER;
    }
    return Math.round(Number(text) * 100);
  });

/** One app's share. Without a commission its rates are not known. */
const appRate = (app: string) =>
  z
    .object({ commission: z.string().trim(), on: z.enum(["item", "order"]), paymentFee: z.string().trim() })
    .transform((row, ctx) => {
      if (!row.commission) return null;
      const commission = percent(`${app} commission`).safeParse(row.commission);
      const fee = percent(`${app} payment fee`).safeParse(row.paymentFee || "0");
      for (const result of [commission, fee]) {
        if (!result.success) ctx.addIssue({ code: "custom", message: result.error.issues[0].message });
      }
      return commission.success && fee.success ? { commission: commission.data, on: row.on, payment_fee: fee.data } : z.NEVER;
    });

export const appRatesSchema = z.object({
  gst: percent("GST on food"),
  feeTax: percent("GST on fees"),
  tds: percent("TDS"),
  swiggy: appRate("Swiggy"),
  zomato: appRate("Zomato"),
  toing: appRate("Toing"),
});

export const deliverySettingsSchema = z
  .object({
    /** The restaurant on the map: two numbers, as Google Maps copies them. */
    location: z.string().transform((value, ctx) => {
      if (!value.trim()) return null;
      const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(value);
      const [lat, lng] = [Number(match?.[1]), Number(match?.[2])];
      if (!match || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        ctx.addIssue({ code: "custom", message: "Enter the two numbers from Google Maps, such as 19.1439, 72.9928." });
        return z.NEVER;
      }
      return { lat, lng };
    }),
    pincodes: z
      .string()
      .transform((value) => [...new Set(value.split(/[\s,]+/).filter(Boolean))])
      .pipe(z.array(z.string().refine(isPinCode, "Each PIN code has 6 digits.")).max(50, "At most 50 PIN codes.")),
    radius: z.string().transform((value, ctx) => {
      const km = Number(value.trim());
      if (!(km >= 0.5 && km <= 20)) {
        ctx.addIssue({ code: "custom", message: "Enter a distance from 0.5 to 20 km." });
        return z.NEVER;
      }
      return km;
    }),
    charge: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    minOrder: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    website: checkbox,
    whatsapp: checkbox,
    cash: checkbox,
  })
  .refine((value) => (!value.location && value.pincodes.length === 0) || value.website || value.whatsapp, {
    path: ["website"],
    message: "Choose at least one way to order, or clear the location and PIN codes to turn delivery off.",
  });

export const discountSchema = z
  .object({
    enabled: checkbox,
    percent: z.coerce.number({ error: "Enter a number." }).int("Use a whole number.").min(0, "0 or more.").max(90, "At most 90."),
    maxOff: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
    minOrder: z.string().transform((value) => value.trim() || "0").pipe(price({ allowZero: true })),
  })
  .refine((value) => !value.enabled || value.percent > 0, { path: ["percent"], message: "Enter a percentage to switch it on." });

export const alertSettingsSchema = z.object({
  enabled: checkbox,
  numbers: z.string().transform((value, ctx) => {
    const parts = value.split(/[,\n]+/).map((part) => part.trim()).filter(Boolean);
    const numbers = parts.map((part) => normalisePhone(part));
    if (numbers.some((number) => !number) || numbers.length > 5) {
      ctx.addIssue({ code: "custom", message: "Enter up to 5 mobile numbers, separated by commas." });
      return z.NEVER;
    }
    return numbers as string[];
  }),
});
