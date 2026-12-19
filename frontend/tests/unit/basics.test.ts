import { describe, expect, it } from "vitest";

import { can, homePathFor } from "@/lib/auth/roles";
import { sniffImage } from "@/lib/images";
import { formatPaise, paiseToInput, rupeesToPaise } from "@/lib/money";
import { parsePlateArt } from "@/lib/plate-art";
import { slugify, uniqueSlug } from "@/lib/slug";
import {
  dishSchema,
  feastSchema,
  loginSchema,
  newStaffSchema,
  optionSchema,
  staffDetailsSchema,
} from "@/lib/validation";

describe("money", () => {
  it("turns rupees into whole paise without rounding errors", () => {
    expect(rupeesToPaise("320")).toBe(32000);
    expect(rupeesToPaise(" 320.5 ")).toBe(32050);
    expect(rupeesToPaise("0.07")).toBe(7);
    expect(rupeesToPaise("1.15")).toBe(115);
  });

  it("refuses anything that is not a plain price", () => {
    for (const bad of ["", "-5", "3.999", "1,000", "1e3", "abc", "₹20"]) {
      expect(rupeesToPaise(bad), bad).toBeNull();
    }
  });

  it("shows prices the Indian way", () => {
    expect(formatPaise(119000)).toBe("₹1,190");
    expect(formatPaise(12345000)).toBe("₹1,23,450");
    expect(formatPaise(32050)).toBe("₹320.50");
    expect(paiseToInput(32050)).toBe("320.50");
    expect(paiseToInput(32000)).toBe("320");
  });
});

describe("roles", () => {
  it("lets only the owner manage the menu and staff", () => {
    expect(can("owner", "manageMenu")).toBe(true);
    for (const role of ["cashier", "kitchen"] as const) {
      expect(can(role, "manageMenu")).toBe(false);
      expect(can(role, "manageStaff")).toBe(false);
    }
  });

  it("gives the manager everything except staff accounts and profit", () => {
    for (const permission of ["manageMenu", "manageOrders", "manageInventory", "viewReports", "manageGrowth"] as const) {
      expect(can("manager", permission), permission).toBe(true);
    }
    expect(can("manager", "manageStaff")).toBe(false);
    expect(can("manager", "viewProfit")).toBe(false);
  });

  it("gives the store keeper inventory only", () => {
    expect(can("store_keeper", "manageInventory")).toBe(true);
    for (const permission of ["viewOverview", "manageOrders", "manageMenu", "manageExpenses", "viewReports"] as const) {
      expect(can("store_keeper", permission), permission).toBe(false);
    }
    expect(homePathFor("store_keeper")).toBe("/admin/inventory");
  });

  it("keeps a delivery rider on the deliveries screen", () => {
    expect(can("rider", "viewDeliveries")).toBe(true);
    for (const permission of ["viewOverview", "viewKitchen", "manageOrders", "manageInventory", "viewReports"] as const) {
      expect(can("rider", permission), permission).toBe(false);
    }
    expect(can("cashier", "viewDeliveries")).toBe(false);
    expect(homePathFor("rider")).toBe("/admin/deliveries");
  });

  it("keeps the kitchen on the kitchen screen", () => {
    expect(can("kitchen", "viewOverview")).toBe(false);
    expect(homePathFor("kitchen")).toBe("/admin/kitchen");
    expect(homePathFor("cashier")).toBe("/admin");
  });
});

describe("slugs, drawings and photos", () => {
  it("makes safe, unique slugs", () => {
    expect(slugify("Paneer Lababdar (Spicy!)")).toBe("paneer-lababdar-spicy");
    expect(slugify("पनीर")).toBe("item");
    expect(uniqueSlug("Naan", ["naan", "naan-2"])).toBe("naan-3");
  });

  it("never draws unchecked colours", () => {
    expect(parsePlateArt({ kind: "bowl", a: "url(x)", b: "#112233" })).toEqual({
      kind: "bowl",
      a: "#e0772b",
      b: "#112233",
    });
    expect(parsePlateArt({ kind: "rocket" })).toBeNull();
    expect(parsePlateArt(null)).toBeNull();
  });

  it("identifies photos by their bytes", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.extension).toBe("jpg");
    const webp = new TextEncoder().encode("RIFF0000WEBPVP8 ");
    expect(sniffImage(webp)?.extension).toBe("webp");
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

describe("form validation", () => {
  const dish = {
    name: " Kulfi ",
    categoryId: "5f0c1f0e-8a3b-4c1d-9b2a-1234567890ab",
    description: "",
    price: "120",
    diet: "veg",
    plate: "sweet",
    sortOrder: "10",
  };

  it("accepts a dish and cleans it", () => {
    expect(dishSchema.parse(dish)).toMatchObject({
      name: "Kulfi",
      price: 12000,
      tag: null,
      isActive: false,
    });
  });

  it("refuses a free dish and a size with no price", () => {
    expect(dishSchema.safeParse({ ...dish, price: "0" }).success).toBe(false);
    expect(optionSchema.safeParse({ kind: "size", name: "Half", price: "0" }).success).toBe(false);
    expect(optionSchema.safeParse({ kind: "addon", name: "No onion", price: "0" }).success).toBe(
      true,
    );
  });

  it("refuses a feast that lists a dish twice or has none", () => {
    const feast = { name: "F", serves: "", includes: "a\n\n b ", price: "1", sortOrder: "1" };
    const item = { item_id: dish.categoryId, quantity: "1" };
    expect(feastSchema.parse({ ...feast, items: [item] }).includes).toEqual(["a", "b"]);
    expect(feastSchema.safeParse({ ...feast, items: [item, item] }).success).toBe(false);
    expect(feastSchema.safeParse({ ...feast, items: [] }).success).toBe(false);
  });

  it("needs a long enough staff password, a Gmail and a mobile number", () => {
    const staff = {
      fullName: "A",
      email: "A@Gmail.com",
      phone: "098765 43210",
      role: "cashier",
      password: "long enough 1",
    };
    expect(newStaffSchema.parse(staff)).toMatchObject({ email: "a@gmail.com", phone: "+919876543210" });
    expect(newStaffSchema.safeParse({ ...staff, password: "short" }).success).toBe(false);
    for (const email of ["a@b.co", "a@gmail.com.evil.co", "a@notgmail.com"]) {
      expect(newStaffSchema.safeParse({ ...staff, email }).success, email).toBe(false);
    }
    expect(newStaffSchema.safeParse({ ...staff, phone: "" }).success).toBe(false);
    // An older login can be saved without a number and without changing address.
    const update = { fullName: "A", email: "a@b.co", phone: "" };
    expect(staffDetailsSchema.parse(update)).toEqual({ ...update, phone: null });
  });

  it("takes an email or a mobile number to sign in", () => {
    const login = (value: string) => loginSchema.safeParse({ login: value, password: "x" }).data?.login;
    expect(login(" A@Gmail.com ")).toEqual({ email: "a@gmail.com", phone: null });
    expect(login("+91 98765-43210")).toEqual({ email: null, phone: "+919876543210" });
    expect(login("rahul")).toBeUndefined();
    expect(login("12345")).toBeUndefined();
  });
});
