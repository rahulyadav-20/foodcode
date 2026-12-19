import Link from "next/link";

import { PERIODS } from "@/lib/reports/periods";
import { cn } from "@/lib/utils";

/** Links between the screens of one area, or between periods. */
export function SubNav({
  label,
  links,
  current,
}: {
  label: string;
  links: { href: string; label: string }[];
  current: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.href === current ? "page" : undefined}
          className={cn(
            "flex min-h-11 min-w-11 items-center justify-center rounded-full border bg-card px-4 text-sm font-semibold hover:bg-muted",
            link.href === current && "border-tone bg-[color-mix(in_srgb,var(--tone)_24%,var(--card))] font-bold hover:bg-[color-mix(in_srgb,var(--tone)_24%,var(--card))]",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

/** "keep" is the rest of the address, such as "&channels=swiggy". */
export function PeriodTabs({ path, current, keep = "" }: { path: string; current: string; keep?: string }) {
  return (
    <SubNav
      label="Period"
      current={`${path}?period=${current}${keep}`}
      links={PERIODS.map((period) => ({ href: `${path}?period=${period.key}${keep}`, label: period.label }))}
    />
  );
}

export const DATA_LINKS = [
  { href: "/admin/data", label: "Tables" },
  { href: "/admin/data/query", label: "Query" },
  { href: "/admin/data/history", label: "History" },
];

export const INVENTORY_LINKS = [
  { href: "/admin/inventory", label: "Stock" },
  { href: "/admin/inventory/purchases", label: "Purchases" },
  { href: "/admin/inventory/recipes", label: "Recipes" },
  { href: "/admin/inventory/count", label: "Count and wastage" },
];

export const GROWTH_LINKS = [
  { href: "/admin/growth", label: "Discounts and points" },
  { href: "/admin/growth/campaigns", label: "Campaigns" },
  { href: "/admin/growth/customers", label: "Customers" },
  { href: "/admin/growth/feedback", label: "Feedback" },
];
