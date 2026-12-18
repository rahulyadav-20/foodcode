import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { AutoRefresh } from "@/components/site/auto-refresh";
import { PageLoading } from "@/components/site/loading";
import { bookingByToken } from "@/lib/booking/load";
import { formatWhen } from "@/lib/booking/slots";
import { BOOKING_LABELS } from "@/lib/booking/status";
import { whatsappLink } from "@/lib/orders/whatsapp";
import { requestOrigin } from "@/lib/request";
import { getBooking, getSiteInfo } from "@/lib/site/data";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  // The link is private: do not send it to sites linked from this page.
  referrer: "no-referrer",
};

async function Booking({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const [booking, settings, info] = await Promise.all([bookingByToken(token), getBooking(), getSiteInfo()]);
  if (!booking) notFound();

  const waiting = booking.status === "pending" || booking.status === "confirmed";
  const guests = `${booking.guests} ${booking.guests === 1 ? "guest" : "guests"}`;
  const message = `FOOD CODE booking #${booking.booking_no}: ${formatWhen(booking.starts_at)}, ${guests}, ${booking.table_name}.\n${await requestOrigin()}/booking/${token}`;

  return (
    <div className="flex flex-col gap-4">
      {waiting ? <AutoRefresh seconds={10} /> : null}
      <header className="rounded-3xl bg-ink p-6 text-center text-white">
        <p className="text-sm font-bold tracking-[0.3em] text-leaf uppercase">Booking #{booking.booking_no}</p>
        <h1 aria-live="polite" className="mt-1 font-display text-3xl font-bold uppercase sm:text-5xl">
          {BOOKING_LABELS[booking.status]}
        </h1>
        {booking.status === "cancelled" && booking.reason ? (
          <p className="mt-2 font-semibold text-gold">Reason: {booking.reason}</p>
        ) : null}
      </header>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-3xl bg-white p-5 text-lg">
        <dt className="font-bold">When</dt>
        <dd>{formatWhen(booking.starts_at)}</dd>
        <dt className="font-bold">Table</dt>
        <dd>{booking.table_name}</dd>
        <dt className="font-bold">Guests</dt>
        <dd>{booking.guests}</dd>
        {booking.occasion ? (
          <>
            <dt className="font-bold">Occasion</dt>
            <dd>{booking.occasion}</dd>
          </>
        ) : null}
      </dl>

      {waiting && settings.whatsapp ? (
        <a
          href={whatsappLink(settings.whatsapp, message)}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#128c4b] font-bold text-[#0b6b38]"
        >
          <MessageCircle aria-hidden="true" className="size-5" />
          Tell us on WhatsApp
        </a>
      ) : null}
      <p className="text-center text-sm">
        Keep this page to see your booking. To change or cancel it, please call or message us.
        {info.phone ? (
          <>
            {" "}
            <a className="font-bold underline" href={`tel:${info.phone.replace(/[^+\d]/g, "")}`}>
              {info.phone}
            </a>
          </>
        ) : null}
      </p>
      <Link href="/menu" className="mx-auto inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-bold text-white uppercase">
        See the menu
      </Link>
    </div>
  );
}

export default function BookingPage({ params }: PageProps<"/booking/[token]">) {
  return (
    <div className="min-h-[70vh] bg-cream text-ink">
      <div className="mx-auto max-w-xl px-3 py-6 sm:px-4">
        <Suspense fallback={<PageLoading />}>
          <Booking params={params} />
        </Suspense>
      </div>
    </div>
  );
}
