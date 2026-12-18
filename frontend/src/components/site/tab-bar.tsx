"use client";

import { Armchair, CalendarCheck, House, MapPin, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", name: "Home", Icon: House },
  { href: "/menu", label: "Menu", name: "Menu", Icon: UtensilsCrossed },
  { href: "/book", label: "Book", name: "Book", Icon: CalendarCheck },
  { href: "/set-your-table", label: "Your table", name: "Set your table", Icon: Armchair },
  { href: "/contact", label: "Visit", name: "Visit", Icon: MapPin },
];

/** On a phone the main links sit at the bottom, within reach of a thumb. */
export function TabBar() {
  return (
    <Suspense fallback={<Tabs pathname="" />}>
      <TabsHere />
    </Suspense>
  );
}

function TabsHere() {
  return <Tabs pathname={usePathname()} />;
}

function Tabs({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/15 bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {TABS.map(({ href, label, name, Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-label={name}
            aria-current={active ? "page" : undefined}
            className={cn("flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-bold", active ? "text-leaf" : "text-white/80")}
          >
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-leaf text-ink")}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
