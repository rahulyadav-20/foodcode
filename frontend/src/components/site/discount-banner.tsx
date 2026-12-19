import { discountText, type Discount } from "@/lib/discount";
import { cn } from "@/lib/utils";

/** The discount, said where people choose. Nothing while it is off. */
export function DiscountBanner({ discount, className }: { discount: Discount; className?: string }) {
  if (!discount.enabled) return null;
  return (
    <section aria-label="Discount" className={cn("bg-gold px-4 py-3 text-center text-ink", className)}>
      <p className="font-display text-2xl font-bold uppercase sm:text-3xl">{discountText(discount)}</p>
      <p className="text-sm font-semibold">It comes off your bill by itself. No code needed.</p>
    </section>
  );
}
