"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export type NavLink = { href: string; label: string };

export function AdminNav({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto p-1 [scrollbar-width:thin] md:flex-wrap">
      {links.map(({ href, label }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold hover:bg-muted",
              active && "bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
