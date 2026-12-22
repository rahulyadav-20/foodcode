import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminBar, AdminSidebar, ScreenTone } from "@/components/admin/admin-nav";
import { ArtIcon } from "@/components/admin/art-icon";
import { LiveOrders } from "@/components/admin/live-orders";
import { LookSwitch } from "@/components/admin/look-switch";
import { OfflineOrders } from "@/components/admin/offline-orders";
import { PrintWatcher } from "@/components/admin/print-watcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { menuFor } from "@/lib/auth/menu";
import { can, ROLE_LABELS, watchFor } from "@/lib/auth/roles";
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
  const watch = watchFor(staff.role);

  return (
    <div className="admin-shell">
      {/* One bar, kept in view, so a new order is seen however far down the screen is. */}
      <header className="admin-glass sticky top-0 z-30 border-b print:hidden">
        <div className="mx-auto flex min-h-14 max-w-7xl items-center gap-x-1.5 px-3 py-1 sm:gap-x-4 sm:px-4">
          <p className="flex shrink-0 items-center gap-2 font-heading text-lg font-extrabold">
            <ArtIcon art="cooking" size={40} className="max-sm:size-8" />
            {/* On a narrow screen the picture stands for the name, to leave room for yours. */}
            <span className="max-md:sr-only">FOOD CODE</span>
          </p>
          {/* Yields to the alerts: the name goes when there is no room to read it. */}
          <p className="@container min-w-0 flex-1 text-sm font-semibold">
            <span className="block truncate @max-[3.5rem]:sr-only">
              {staff.fullName}{" "}
              <span className="rounded-full border bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground max-sm:hidden">
                {ROLE_LABELS[staff.role]}
              </span>
            </span>
          </p>
          {watch ? <LiveOrders watch={watch} /> : null}
          {can(staff.role, "usePrinter") ? <PrintWatcher /> : null}
          <LookSwitch />
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm" className="max-sm:size-11 max-sm:px-0">
              {/* Only the door on a phone, to leave room for the alerts. */}
              <LogOut aria-hidden="true" className="sm:hidden" />
              <span className="max-sm:sr-only">Sign out</span>
            </Button>
          </form>
        </div>
      </header>
      <div className="admin-glass border-b px-2 lg:hidden print:hidden">
        <div className="mx-auto max-w-7xl">
          <AdminBar groups={groups} />
        </div>
      </div>
      <div className="mx-auto max-w-7xl lg:flex">
        <aside className="admin-glass hidden w-60 shrink-0 border-r lg:block print:hidden">
          <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-2">
            <AdminSidebar groups={groups} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <ScreenTone groups={groups}>
            <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-3 sm:gap-6 sm:py-6">
              {can(staff.role, "manageOrders") ? <OfflineOrders /> : null}
              {children}
            </main>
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
