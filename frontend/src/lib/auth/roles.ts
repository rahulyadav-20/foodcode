export const ROLES = ["owner", "manager", "cashier", "kitchen", "store_keeper", "rider"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  kitchen: "Kitchen",
  store_keeper: "Store keeper",
  rider: "Delivery rider",
};

/**
 * Who may do what. The manager gets everything except staff accounts and profit;
 * the store keeper gets inventory only, and a delivery rider their deliveries.
 * Everyone records their own attendance.
 */
const PERMISSIONS = {
  viewOverview: ["owner", "manager", "cashier"],
  viewKitchen: ["owner", "manager", "kitchen"],
  viewDeliveries: ["owner", "manager", "rider"],
  manageMenu: ["owner", "manager"],
  manageStaff: ["owner"],
  manageData: ["owner"],
  manageWebsite: ["owner", "manager"],
  manageOrders: ["owner", "manager", "cashier"],
  manageCustomers: ["owner", "manager", "cashier"],
  manageTables: ["owner", "manager"],
  manageBookings: ["owner", "manager", "cashier"],
  manageInventory: ["owner", "manager", "store_keeper"],
  manageExpenses: ["owner", "manager"],
  viewReports: ["owner", "manager"],
  viewProfit: ["owner"],
  manageGrowth: ["owner", "manager"],
  usePrinter: ["owner", "manager", "cashier", "kitchen"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export type Watch = "counter" | "kitchen" | "rider";

/** What this role's screens listen for, if anything. */
export function watchFor(role: Role): Watch | null {
  if (can(role, "manageOrders")) return "counter";
  if (can(role, "viewKitchen")) return "kitchen";
  return can(role, "viewDeliveries") ? "rider" : null;
}

export function homePathFor(role: Role): string {
  if (role === "kitchen") return "/admin/kitchen";
  if (role === "rider") return "/admin/deliveries";
  return role === "store_keeper" ? "/admin/inventory" : "/admin";
}
