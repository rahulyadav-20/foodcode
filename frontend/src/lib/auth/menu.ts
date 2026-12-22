import type { Art } from "@/lib/art";
import type { Tone } from "@/lib/tones";
import { can, type Permission, type Role } from "./roles";

/** "also" are the other screens that count as this one being open; "art" overrides the picture. */
export type MenuLink = { href: string; label: string; also?: string[]; art?: Art };
export type MenuGroup = { title: string; tone: Tone; links: MenuLink[] };

/**
 * The screens inside Settings. They share one place in the menu and a row of tabs at the
 * top of each, so what is set up once (payments, the printer, the website, the tables) is
 * found in one place. Each is open to whoever its permission allows.
 */
const SETTINGS: (MenuLink & { permission: Permission })[] = [
  { href: "/admin/settings", label: "General", permission: "manageWebsite" },
  { href: "/admin/printer", label: "Printer", permission: "usePrinter" },
  { href: "/admin/website", label: "Website", permission: "manageWebsite" },
  { href: "/admin/tables", label: "Tables", permission: "manageTables" },
];

/** The Settings screens this role may open, in the order of the tabs. */
export function settingsLinks(role: Role): MenuLink[] {
  return SETTINGS.filter((link) => can(role, link.permission)).map(({ href, label }) => ({ href, label }));
}

/**
 * The admin menu, with what is used most at the top. Each screen names the
 * permission its page asks for; one without a permission is for everyone.
 */
const MENU: { title: string; tone: Tone; links: (MenuLink & { permission?: Permission; settings?: true })[] }[] = [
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
      // Opens the first of its screens this role may use; see SETTINGS.
      { href: "/admin/settings", label: "Settings", settings: true },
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
  const settings = settingsLinks(role);
  return MENU.map(({ title, tone, links }) => ({
    title,
    tone,
    links: links.flatMap((link): MenuLink[] => {
      if (link.settings) {
        return settings.length > 0
          ? [{ href: settings[0].href, label: link.label, also: settings.map((screen) => screen.href), art: "gear" }]
          : [];
      }
      return !link.permission || can(role, link.permission) ? [{ href: link.href, label: link.label }] : [];
    }),
  })).filter((group) => group.links.length > 0);
}
