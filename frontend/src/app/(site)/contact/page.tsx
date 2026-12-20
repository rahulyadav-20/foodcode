import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { ArtIcon } from "@/components/admin/art-icon";
import { PageLoading } from "@/components/site/loading";
import { getSiteInfo } from "@/lib/site/data";
import type { Art } from "@/lib/art";
import { formatTime } from "@/lib/site/hours";

export const metadata: Metadata = {
  title: "Visit us",
  description: "Where to find FOOD CODE and how to reach us.",
};

/** A detail the owner has not given yet is marked, never invented. */
function Row({ art, label, value, missing = "To be added" }: { art: Art; label: string; value: ReactNode; missing?: string }) {
  return (
    <div className="relative rounded-2xl border border-white/10 bg-linear-to-br from-white/10 to-white/[0.03] p-4 pl-28 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]">
      <dt className="font-display text-lg font-bold text-leaf uppercase">
        <span className="absolute top-4 left-4 grid size-20 place-items-center rounded-2xl bg-radial from-white to-[#e9e4d4] shadow-lg">
          <ArtIcon art={art} size={64} />
        </span>
        {label}
      </dt>
      <dd className="mt-1 min-h-14 text-lg whitespace-pre-line">
        {value ?? <span className="text-white/60 italic">{missing}</span>}
      </dd>
    </div>
  );
}

async function Details() {
  const info = await getSiteInfo();
  const link = "underline underline-offset-4";
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        <Row art="pin" label="Address" value={info.address} />
        <Row
          art="clock"
          label="Opening hours"
          value={info.hours ? `${formatTime(info.hours.open)} to ${formatTime(info.hours.close)}` : null}
          missing="To be confirmed"
        />
        <Row
          art="mobile"
          label="Phone"
          value={info.phone ? <a className={link} href={`tel:${info.phone.replace(/[^+\d]/g, "")}`}>{info.phone}</a> : null}
        />
        <Row art="mail" label="Email" value={info.email ? <a className={link} href={`mailto:${info.email}`}>{info.email}</a> : null} />
        {info.seatingNote ? <Row art="chair" label="Seating" value={info.seatingNote} /> : null}
      </dl>
      {info.address ? (
        <iframe
          title="Map to FOOD CODE"
          src={`https://www.google.com/maps?q=${encodeURIComponent(info.address)}&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="mt-4 h-80 w-full rounded-3xl border-0"
        />
      ) : (
        <p className="mt-4 rounded-3xl border border-dashed border-white/25 p-8 text-center text-white/70">
          The map appears here once the address is added.
        </p>
      )}
    </>
  );
}

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 font-display text-5xl font-bold uppercase sm:text-7xl">
        Visit <span className="text-leaf">us.</span>
      </h1>
      <Suspense fallback={<PageLoading />}>
        <Details />
      </Suspense>
    </div>
  );
}
