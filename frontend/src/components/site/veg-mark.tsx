import { cn } from "@/lib/utils";

/** The green or red square used on Indian menus, with its meaning in words. */
export function VegMark({ diet, className }: { diet: "veg" | "non_veg"; className?: string }) {
  const veg = diet === "veg";
  return (
    <span
      className={cn(
        "relative inline-grid size-4 shrink-0 place-items-center rounded-[3px] border-2 bg-white",
        veg ? "border-[#3f7d12]" : "border-[#b3261e]",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", veg ? "bg-[#3f7d12]" : "bg-[#b3261e]")} />
      <span className="sr-only">{veg ? "Veg" : "Non-veg"}</span>
    </span>
  );
}
