export const ROLES = ["owner", "cashier", "kitchen"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  cashier: "Cashier",
  kitchen: "Kitchen",
};

/** Who may do what. Later phases add their permissions here. */
const PERMISSIONS = {
  viewOverview: ["owner", "cashier"],
  viewKitchen: ["owner", "kitchen"],
  manageMenu: ["owner"],
  manageStaff: ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function homePathFor(role: Role): string {
  return role === "kitchen" ? "/admin/kitchen" : "/admin";
}
