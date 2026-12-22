import type { Tone } from "@/lib/tones";
import { can, type Permission, type Role } from "./roles";

export type MenuLink = { href: string; label: string };
export type MenuGroup = { title: string; tone: Tone; links: MenuLink[] };

/**
 * The admin menu, with what is used most at the top. Each screen names the
 * permission its page asks for; one without a permission is for everyone.
 */
const MENU: { title: string; tone: Tone; links: (MenuLink & { permission?: Permission })[] }[] = [
  {
    title: "Daily work",
    tone: "blue",
    links: [
      { href: "/admin", label: "Overview", permission: "viewOverview" },
      { href: "/admin/orders", label: "Orders", permission: "manageOrders" },
      { href: "/admin/pos", label: "Counter", permission: "manageOrders" },
      { href: "/admin/kitchen", label: "Kitchen", permission: "viewKitchen" },
      { href: "/admin/deliveries", label: "Deliveries", permission: "viewDeliveries" },
      { href: "/admin/bookings", label: "Bookings", permission: "manageBookings" },
      { href: "/admin/customers", label: "Customers", permission: "manageCustomers" },
      { href: "/admin/closing", label: "Closing", permission: "manageOrders" },
      { href: "/admin/printer", label: "Printer", permission: "usePrinter" },
    ],
  },
  {
    title: "Menu and stock",
    tone: "orange",
    links: [
      { href: "/admin/menu", label: "Dishes", permission: "manageMenu" },
      { href: "/admin/categories", label: "Categories", permission: "manageMenu" },
      { href: "/admin/feasts", label: "Feasts", permission: "manageMenu" },
      { href: "/admin/inventory", label: "Inventory", permission: "manageInventory" },
    ],
  },
  {
    title: "Money and growth",
    tone: "aqua",
    links: [
      { href: "/admin/reports", label: "Reports", permission: "viewReports" },
      { href: "/admin/expenses", label: "Expenses", permission: "manageExpenses" },
      { href: "/admin/growth", label: "Discounts", permission: "manageGrowth" },
      { href: "/admin/google", label: "Google", permission: "manageGrowth" },
    ],
  },
  {
    title: "Setup",
    tone: "violet",
    links: [
      { href: "/admin/website", label: "Website", permission: "manageWebsite" },
      { href: "/admin/tables", label: "Tables", permission: "manageTables" },
      { href: "/admin/settings", label: "Settings", permission: "manageWebsite" },
      { href: "/admin/data", label: "Database", permission: "manageData" },
    ],
  },
  {
    title: "Team",
    tone: "magenta",
    links: [
      // Everyone records their own.
      { href: "/admin/attendance", label: "Attendance" },
      { href: "/admin/staff", label: "Staff", permission: "manageStaff" },
    ],
  },
];

/** The screens this role may open, in their groups. An empty group is left out. */
export function menuFor(role: Role): MenuGroup[] {
  return MENU.map(({ title, tone, links }) => ({
    title,
    tone,
    links: links
      .filter((link) => !link.permission || can(role, link.permission))
      .map(({ href, label }) => ({ href, label })),
  })).filter((group) => group.links.length > 0);
}
