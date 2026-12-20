"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { ArtIcon } from "@/components/admin/art-icon";
import { summarize } from "@/lib/site/cart";
import { store, useStore } from "@/lib/site/store";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/book", label: "Book" },
  { href: "/set-your-table", label: "Set your table" },
  { href: "/contact", label: "Visit" },
];

/** On pages such as an order link, the address is known only in the browser. */
export function Header() {
  return (
    <Suspense fallback={<HeaderBar pathname="" />}>
      <HeaderHere />
    </Suspense>
  );
}

function HeaderHere() {
  return <HeaderBar pathname={usePathname()} />;
}

function HeaderBar({ pathname }: { pathname: string }) {
  const { lines, catalog } = useStore();
  const count = catalog ? summarize(lines, catalog).count : 0;

  return (
    <header className="sticky top-0 z-30 bg-linear-to-b from-ink from-75% to-ink/0 px-2 pt-2 sm:px-4 sm:pt-3">
      <div className="mx-auto flex max-w-6xl items-center gap-x-3 rounded-full border border-white/15 bg-ink/90 py-1.5 pr-2 pl-4 shadow-xl backdrop-blur">
        <Link href="/" className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide text-white">
          <ArtIcon art="cooking" size={40} className="-my-1" />
          <span>
            FOOD <span className="text-leaf">CODE</span>
          </span>
        </Link>
        {/* On a phone these links are in the bar at the bottom. */}
        <nav aria-label="Main" className="hidden flex-1 justify-center gap-1 md:flex">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-full px-4 text-sm font-bold whitespace-nowrap uppercase",
                  active ? "bg-leaf text-ink" : "text-white hover:bg-white/10",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => store.setOpen(true)}
          className="ml-auto flex min-h-11 items-center gap-2 rounded-full bg-gold px-4 text-sm font-bold text-ink md:ml-0"
        >
          <ArtIcon art="bags" size={28} />
          {/* A new key replays the little bounce each time the number changes. */}
          Order{" "}
          <span key={count} className={cn("tabular-nums", count > 0 && "inline-block animate-in zoom-in-50")}>
            {count}
          </span>
        </button>
      </div>
    </header>
  );
}
