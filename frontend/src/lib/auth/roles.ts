export const ROLES = ["owner", "manager", "cashier", "kitchen", "store_keeper"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  kitchen: "Kitchen",
  store_keeper: "Store keeper",
};

/**
 * Who may do what. The manager gets everything except staff accounts and profit;
 * the store keeper gets inventory only. Everyone records their own attendance.
 */
const PERMISSIONS = {
  viewOverview: ["owner", "manager", "cashier"],
  viewKitchen: ["owner", "manager", "kitchen"],
  manageMenu: ["owner", "manager"],
  manageStaff: ["owner"],
  manageWebsite: ["owner", "manager"],
  manageOrders: ["owner", "manager", "cashier"],
  manageTables: ["owner", "manager"],
  manageBookings: ["owner", "manager", "cashier"],
  manageInventory: ["owner", "manager", "store_keeper"],
  manageExpenses: ["owner", "manager"],
  viewReports: ["owner", "manager"],
  viewProfit: ["owner"],
  manageGrowth: ["owner", "manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function homePathFor(role: Role): string {
  if (role === "kitchen") return "/admin/kitchen";
  return role === "store_keeper" ? "/admin/inventory" : "/admin";
}
