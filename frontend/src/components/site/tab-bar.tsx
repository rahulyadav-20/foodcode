"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { ArtIcon } from "@/components/admin/art-icon";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", name: "Home", art: "house" },
  { href: "/menu", label: "Menu", name: "Menu", art: "dividers" },
  { href: "/book", label: "Book", name: "Book", art: "calendar" },
  { href: "/set-your-table", label: "Your table", name: "Set your table", art: "chair" },
  { href: "/contact", label: "Visit", name: "Visit", art: "pin" },
] as const;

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
      {TABS.map(({ href, label, name, art }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-label={name}
            aria-current={active ? "page" : undefined}
            className={cn("flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-bold", active ? "text-leaf" : "text-white/80")}
          >
            <span className={cn("grid h-9 w-14 place-items-center rounded-full", active && "bg-white/15 ring-1 ring-leaf/70")}>
              <ArtIcon art={art} size={32} />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
