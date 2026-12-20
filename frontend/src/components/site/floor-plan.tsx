import type { FloorTable, TableState } from "@/lib/booking/status";
import { cn } from "@/lib/utils";

const NOTES: Record<TableState, string> = {
  free: "Free",
  booked: "Booked",
  occupied: "In use",
  small: "Too small",
};

/** A table seen from above, with a dot for each chair. */
function Drawing({ seats, className }: { seats: number; className: string }) {
  const chairs = Array.from({ length: Math.min(seats, 10) }, (_, i) => {
    const angle = (i / Math.min(seats, 10)) * 2 * Math.PI - Math.PI / 4;
    return { x: 40 + 31 * Math.cos(angle), y: 40 + 31 * Math.sin(angle) };
  });
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80" className={className}>
      {chairs.map((chair, i) => (
        <circle key={i} cx={chair.x} cy={chair.y} r="8" className="fill-current opacity-40" />
      ))}
      <rect x="18" y="18" width="44" height="44" rx="12" className="fill-current" />
    </svg>
  );
}

/** The room, with each table where the owner placed it. A free table can be chosen. */
export function FloorPlan({
  tables,
  selected,
  onSelect,
}: {
  tables: FloorTable[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const columns = Math.max(1, ...tables.map((table) => table.x));
  // One table is a line of its own, not a room to pick from.
  const only = tables.length === 1;
  return (
    <div
      className={cn("grid gap-2", !only && "rounded-3xl border-2 border-dashed border-ink/20 bg-cream p-3")}
      style={only ? undefined : { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {tables.map((table) => {
        const free = table.state === "free";
        const chosen = table.id === selected;
        return (
          <label
            key={table.id}
            data-state={table.state}
            style={only ? undefined : { gridColumn: table.x, gridRow: table.y }}
            className={cn(
              "relative flex min-w-0 flex-col items-center rounded-2xl border-2 border-transparent bg-white p-2 text-center",
              free ? "cursor-pointer text-[#3f7d12] has-focus-visible:outline-3 has-focus-visible:outline-gold" : "text-ink/35",
              chosen && "border-ink bg-leaf text-ink",
              only && "flex-row gap-3 text-left",
              only && !chosen && "border-ink/15",
            )}
          >
            <input
              type="radio"
              name="tableId"
              value={table.id}
              checked={chosen}
              disabled={!free}
              onChange={() => onSelect(table.id)}
              className="absolute inset-0 size-full cursor-pointer appearance-none disabled:cursor-not-allowed"
            />
            <Drawing seats={table.seats} className={only ? "size-12 shrink-0" : "size-20"} />
            <span className={cn("flex min-w-0 flex-col", !only && "w-full")}>
              <span className="font-bold break-words text-ink">{table.name}</span>
              <span className="text-sm text-ink/80">
                {table.seats} seats · {chosen ? "Yours" : NOTES[table.state]}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
