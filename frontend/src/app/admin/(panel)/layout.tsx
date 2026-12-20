import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminBar, AdminSidebar, ScreenTone } from "@/components/admin/admin-nav";
import { ArtIcon } from "@/components/admin/art-icon";
import { LiveOrders } from "@/components/admin/live-orders";
import { LookSwitch } from "@/components/admin/look-switch";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { menuFor } from "@/lib/auth/menu";
import { ROLE_LABELS, watchFor } from "@/lib/auth/roles";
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
      <header className="admin-glass border-b print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-x-2 px-4 py-2 max-sm:py-1 sm:gap-x-4">
          <p className="flex shrink-0 items-center gap-2 font-heading text-lg font-extrabold">
            <ArtIcon art="cooking" size={40} className="max-sm:size-8" />
            {/* On a narrow phone the picture stands for the name, to leave room for yours. */}
            <span className="max-[28rem]:sr-only">FOOD CODE</span>
          </p>
          <p className="min-w-0 flex-1 truncate text-right text-sm font-semibold">
            {staff.fullName}{" "}
            <span className="rounded-full border bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{ROLE_LABELS[staff.role]}</span>
          </p>
          <LookSwitch />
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
        <aside className="admin-glass hidden w-60 shrink-0 border-r lg:block print:hidden">
          <div className="sticky top-0 max-h-dvh overflow-y-auto px-2">
            <AdminSidebar groups={groups} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          {watch ? <LiveOrders watch={watch} /> : null}
          <ScreenTone groups={groups}>
            <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-3 sm:gap-6 sm:py-6">{children}</main>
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
