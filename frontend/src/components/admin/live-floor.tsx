import { freeTable, seatWalkIn, toggleBilling } from "@/app/admin/(panel)/bookings/actions";
import { formatWhen } from "@/lib/booking/slots";
import { placeTables } from "@/lib/booking/floor";
import { formatClock } from "@/lib/orders/time";
import { cn } from "@/lib/utils";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { Elapsed } from "./elapsed";
import { TextField } from "./fields";
import type { AdminBooking } from "./booking-card";

export type FloorEntry = { id: string; name: string; seats: number; x: number; y: number };
export type Session = { id: string; table_id: string; guests: number | null; opened_at: string; billing_at: string | null };

const STATES = {
  free: { label: "Free", box: "border-border" },
  reserved: { label: "Reserved", box: "border-accent bg-accent/20" },
  occupied: { label: "Occupied", box: "border-primary bg-primary/10" },
  billing: { label: "Billing", box: "border-primary bg-accent/40" },
} as const;

/** Every table as it is now. `now` is when the page was drawn. */
export function LiveFloor({
  tables,
  sessions,
  bookings,
  now,
}: {
  tables: FloorEntry[];
  sessions: Session[];
  bookings: AdminBooking[];
  now: number;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {placeTables(tables).map((table) => {
        const session = sessions.find((entry) => entry.table_id === table.id);
        const coming = bookings.filter(
          (booking) =>
            booking.table_id === table.id &&
            (booking.status === "pending" || booking.status === "confirmed") &&
            Date.parse(booking.ends_at) > now,
        );
        const next = coming[0];
        // Held from half an hour before the booked time.
        const reserved = next && Date.parse(next.starts_at) <= now + 30 * 60_000;
        const state = session ? (session.billing_at ? "billing" : "occupied") : reserved ? "reserved" : "free";

        return (
          <li
            key={table.id}
            data-floor={table.name}
            data-state={state}
            // Where the owner placed it, once there is room for the plan.
            style={{ "--x": table.x, "--y": table.y } as React.CSSProperties}
            className={cn(
              "flex flex-col gap-2 rounded-xl border-2 p-3 lg:col-start-(--x) lg:row-start-(--y)",
              STATES[state].box,
            )}
          >
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-heading text-lg font-extrabold">{table.name}</span>
              <span className="font-bold">{STATES[state].label}</span>
            </p>
            <p className="text-sm text-muted-foreground">{table.seats} seats</p>
            {session ? (
              <p className="text-sm">
                {session.guests ? `${session.guests} seated, ` : ""}since {formatClock(session.opened_at)} ·{" "}
                <Elapsed since={session.opened_at} />
              </p>
            ) : null}
            {next ? (
              <p className="text-sm font-semibold">
                Next: {next.customer_name}, {formatWhen(next.starts_at)}
              </p>
            ) : null}
            {session ? (
              <div key={session.id} className="flex flex-wrap gap-2">
                <ActionForm action={toggleBilling}>
                  <input type="hidden" name="id" value={session.id} />
                  <SubmitButton size="sm" variant="outline" pendingText="Working…">
                    {session.billing_at ? "Not billing yet" : "Bill asked"}
                  </SubmitButton>
                  <FormMessage />
                </ActionForm>
                <ActionForm action={freeTable}>
                  <input type="hidden" name="id" value={session.id} />
                  <SubmitButton size="sm" pendingText="Working…">
                    Free table
                  </SubmitButton>
                  <FormMessage />
                </ActionForm>
              </div>
            ) : (
              <ActionForm action={seatWalkIn} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="tableId" value={table.id} />
                <TextField
                  label="Walk-in guests"
                  name="guests"
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={Math.min(2, table.seats)}
                  className="w-28"
                />
                <SubmitButton size="sm" variant="outline" pendingText="Seating…">
                  Seat
                </SubmitButton>
                <FormMessage className="w-full" />
              </ActionForm>
            )}
          </li>
        );
      })}
    </ul>
  );
}
