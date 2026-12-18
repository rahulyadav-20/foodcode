import type { Metadata } from "next";
import { Suspense } from "react";

import { BookingForm } from "@/components/site/booking-form";
import { PageLoading } from "@/components/site/loading";
import { firstSlot, startsAt } from "@/lib/booking/slots";
import { getBooking, getFloor } from "@/lib/site/data";

export const metadata: Metadata = {
  title: "Book a table",
  description: "Choose a date, a time and your table at FOOD CODE.",
};

async function Booking() {
  const booking = await getBooking();
  if (booking.maxGuests === 0) {
    return <p className="py-10 text-center">Table booking is not open just now.</p>;
  }
  const now = new Date();
  const guests = Math.min(2, booking.maxGuests);
  const initial = { ...firstSlot(booking.hours, now), guests };
  const tables = await getFloor(startsAt(initial.date, initial.time), guests);
  return (
    <BookingForm
      hours={booking.hours}
      maxGuests={booking.maxGuests}
      now={now.getTime()}
      initial={initial}
      initialTables={tables}
    />
  );
}

export default function BookPage() {
  return (
    <div className="min-h-[70vh] bg-cream text-ink">
      <div className="mx-auto max-w-5xl px-3 py-6 sm:px-4">
        <h1 className="mb-4 font-display text-4xl font-bold uppercase sm:text-6xl">
          Book a <span className="text-[#3f7d12]">table.</span>
        </h1>
        <Suspense fallback={<PageLoading />}>
          <Booking />
        </Suspense>
      </div>
    </div>
  );
}
