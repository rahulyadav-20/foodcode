import { MessageCircle, Phone } from "lucide-react";

import { moveBooking } from "@/app/admin/(panel)/bookings/actions";
import { Card, CardContent } from "@/components/ui/card";
import { formatWhen } from "@/lib/booking/slots";
import { BOOKING_LABELS, type BookingStatus } from "@/lib/booking/status";
import { whatsappLink } from "@/lib/orders/whatsapp";
import { TONE, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { TextField } from "./fields";
import { ToneBadge } from "./tone";

export type AdminBooking = {
  id: string;
  booking_no: number;
  source: string;
  status: BookingStatus;
  table_id: string;
  table_name: string;
  starts_at: string;
  ends_at: string;
  guests: number;
  customer_name: string;
  customer_phone: string;
  occasion: string;
  requests: string;
  reason: string | null;
};

const STATUS_TONE: Record<BookingStatus, Tone> = {
  pending: "warning",
  confirmed: "blue",
  arrived: "good",
  completed: "quiet",
  cancelled: "critical",
  no_show: "critical",
};

function reply(booking: AdminBooking) {
  const about = `FOOD CODE booking #${booking.booking_no}, ${formatWhen(booking.starts_at)}:`;
  if (booking.status === "pending") return `${about} we have your request and will confirm it shortly.`;
  if (booking.status === "cancelled") {
    return `${about} sorry, we cannot keep it${booking.reason ? ` (${booking.reason})` : ""}.`;
  }
  return `${about} confirmed for ${booking.guests}. See you soon.`;
}

/** `now` is when the page was drawn: it decides which steps make sense yet. */
export function BookingCard({ booking, now }: { booking: AdminBooking; now: number }) {
  const starts = Date.parse(booking.starts_at);
  const waiting = booking.status === "pending" || booking.status === "confirmed";
  const canArrive = waiting && starts <= now + 2 * 3_600_000;
  const canMiss = waiting && starts <= now;

  const step = (to: BookingStatus, label: string, variant: "default" | "outline" = "default") => (
    <ActionForm action={moveBooking}>
      <input type="hidden" name="id" value={booking.id} />
      <input type="hidden" name="to" value={to} />
      <SubmitButton variant={variant} pendingText="Working…">
        {label}
      </SubmitButton>
      <FormMessage />
    </ActionForm>
  );

  return (
    <Card
      data-booking={booking.booking_no}
      className={cn(TONE[STATUS_TONE[booking.status]], "border-t-4 border-tone", booking.status === "pending" && "ring-2 ring-tone")}
    >
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-heading text-lg font-extrabold">{formatWhen(booking.starts_at)}</h3>
          <p className="font-semibold">
            {booking.table_name} · {booking.guests} {booking.guests === 1 ? "guest" : "guests"}
          </p>
          <p className="text-sm text-muted-foreground">
            #{booking.booking_no} · {booking.source === "web" ? "Website" : "Taken by staff"}
          </p>
          <ToneBadge tone={STATUS_TONE[booking.status]} className="ml-auto">
            {BOOKING_LABELS[booking.status]}
          </ToneBadge>
        </div>
        <p className="flex flex-wrap items-center gap-x-3">
          <span className="font-semibold">{booking.customer_name}</span>
          <a className="inline-flex min-h-11 items-center gap-1 underline" href={`tel:${booking.customer_phone}`}>
            <Phone aria-hidden="true" className="size-4" />
            {booking.customer_phone}
          </a>
          <a
            className="inline-flex min-h-11 items-center gap-1 underline"
            href={whatsappLink(booking.customer_phone, reply(booking))}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            Reply on WhatsApp
          </a>
        </p>
        {booking.occasion ? <p className="text-sm">Occasion: {booking.occasion}</p> : null}
        {booking.requests ? <p className="rounded-lg bg-accent/30 p-2 font-semibold">Request: {booking.requests}</p> : null}
        {booking.reason ? <p className="text-sm">Reason: {booking.reason}</p> : null}

        {waiting || booking.status === "arrived" ? (
          // A new status starts these buttons afresh, with no old message.
          <div key={booking.status} className="flex flex-wrap items-start gap-2">
            {booking.status === "pending" ? step("confirmed", "Confirm") : null}
            {canArrive ? step("arrived", "Arrived", booking.status === "pending" ? "outline" : "default") : null}
            {booking.status === "arrived" ? step("completed", "Finished") : null}
            {canMiss ? step("no_show", "No-show", "outline") : null}
            {waiting ? (
              <span className="ml-auto">
                <ConfirmAction
                  action={moveBooking}
                  fields={{ id: booking.id, to: "cancelled" }}
                  label="Cancel booking"
                  title={`Cancel booking #${booking.booking_no}?`}
                  description="The table becomes free. The guest sees your reason on their booking page."
                  triggerVariant="ghost"
                >
                  <TextField label="Reason (optional)" name="reason" maxLength={200} />
                </ConfirmAction>
              </span>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
