import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminBar, AdminSidebar, ScreenTone } from "@/components/admin/admin-nav";
import { LiveOrders } from "@/components/admin/live-orders";
import { PlateDefs } from "@/components/plate-art";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { menuFor } from "@/lib/auth/menu";
import { can, ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { signOut } from "../login/actions";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · FOOD CODE admin" },
  robots: { index: false, follow: false },
};

async function Shell({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const groups = menuFor(staff.role);
  // The one screen whose news this person hears.
  const watch = can(staff.role, "manageOrders")
    ? "counter"
    : can(staff.role, "viewKitchen")
      ? "kitchen"
      : can(staff.role, "viewDeliveries")
        ? "rider"
        : null;

  return (
    <div className="admin-shell">
      <header className="admin-glass border-b print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-x-4 px-4 py-2">
          <p className="shrink-0 font-heading text-lg font-extrabold">FOOD CODE</p>
          <p className="min-w-0 flex-1 truncate text-right text-sm">
            {staff.fullName}{" "}
            <span className="text-muted-foreground">({ROLE_LABELS[staff.role]})</span>
          </p>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
        <div className="px-2 lg:hidden">
          <AdminBar groups={groups} />
        </div>
      </header>
      <div className="mx-auto max-w-7xl lg:flex">
        <aside className="admin-glass hidden w-52 shrink-0 border-r lg:block print:hidden">
          <div className="sticky top-0 max-h-dvh overflow-y-auto px-2">
            <AdminSidebar groups={groups} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          {watch ? <LiveOrders watch={watch} /> : null}
          <PlateDefs />
          <ScreenTone groups={groups}>
            <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">{children}</main>
          </ScreenTone>
        </div>
      </div>
    </div>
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
