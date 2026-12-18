import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminNav, type NavLink } from "@/components/admin/admin-nav";
import { LiveOrders } from "@/components/admin/live-orders";
import { PlateDefs } from "@/components/plate-art";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS, type Permission } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { signOut } from "../login/actions";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · FOOD CODE admin" },
  robots: { index: false, follow: false },
};

const LINKS: (NavLink & { permission?: Permission })[] = [
  { href: "/admin", label: "Overview", permission: "viewOverview" },
  { href: "/admin/orders", label: "Orders", permission: "manageOrders" },
  { href: "/admin/pos", label: "POS", permission: "manageOrders" },
  { href: "/admin/bookings", label: "Bookings", permission: "manageBookings" },
  { href: "/admin/kitchen", label: "Kitchen", permission: "viewKitchen" },
  { href: "/admin/reports", label: "Reports", permission: "viewReports" },
  { href: "/admin/inventory", label: "Inventory", permission: "manageInventory" },
  { href: "/admin/expenses", label: "Expenses", permission: "manageExpenses" },
  { href: "/admin/growth", label: "Growth", permission: "manageGrowth" },
  { href: "/admin/menu", label: "Dishes", permission: "manageMenu" },
  { href: "/admin/categories", label: "Categories", permission: "manageMenu" },
  { href: "/admin/feasts", label: "Feasts", permission: "manageMenu" },
  { href: "/admin/website", label: "Website", permission: "manageWebsite" },
  { href: "/admin/tables", label: "Tables", permission: "manageTables" },
  { href: "/admin/staff", label: "Staff", permission: "manageStaff" },
  // Everyone records their own.
  { href: "/admin/attendance", label: "Attendance" },
];

async function Shell({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const links = LINKS.filter((link) => !link.permission || can(staff.role, link.permission)).map(
    ({ href, label }) => ({ href, label }),
  );

  return (
    <>
      <header className="border-b bg-card print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <p className="font-heading text-lg font-extrabold">FOOD CODE</p>
          <p className="ml-auto text-sm">
            {staff.fullName}{" "}
            <span className="text-muted-foreground">({ROLE_LABELS[staff.role]})</span>
          </p>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
        <div className="mx-auto max-w-5xl px-3 pb-1">
          <AdminNav links={links} />
        </div>
      </header>
      {can(staff.role, "manageOrders") || can(staff.role, "viewKitchen") ? (
        <LiveOrders watch={can(staff.role, "manageOrders") ? "counter" : "kitchen"} />
      ) : null}
      <PlateDefs />
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">{children}</main>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <Shell>{children}</Shell>
    </Suspense>
  );
}
