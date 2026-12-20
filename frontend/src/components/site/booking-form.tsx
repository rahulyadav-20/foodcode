"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { ArtIcon } from "@/components/admin/art-icon";
import { bookTable, checkTables } from "@/app/(site)/book/actions";
import { addDays, dateIST, formatWhen, startsAt, timesOn, type Hours } from "@/lib/booking/slots";
import { OCCASIONS, type FloorTable } from "@/lib/booking/status";
import { newKey } from "@/lib/new-key";
import { formatTime } from "@/lib/site/hours";
import { FloorPlan } from "./floor-plan";

const INPUT = "h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 text-base aria-invalid:border-chili";
const CARD = "flex flex-col gap-4 rounded-3xl bg-white p-4 shadow-sm sm:p-6";
const TITLE = "font-display text-xl font-bold uppercase";

function Field({ label, error, children }: { label: string; error?: string[]; children: (props: object) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined })}
      {error ? <p className="text-sm font-semibold text-chili">{error.join(" ")}</p> : null}
    </div>
  );
}

type Slot = { date: string; time: string; guests: number };

export function BookingForm({
  hours,
  maxGuests,
  now,
  initial,
  initialTables,
}: {
  hours: Hours;
  maxGuests: number;
  /** When the server drew the page, so both draw the same list of times. */
  now: number;
  initial: Slot;
  initialTables: FloorTable[];
}) {
  const router = useRouter();
  const [slot, setSlot] = useState(initial);
  const [tables, setTables] = useState(initialTables);
  const [chosen, setChosen] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ message: string; fields?: Record<string, string[] | undefined> } | null>(null);
  const [checking, startChecking] = useTransition();
  const [pending, startTransition] = useTransition();
  const latest = useRef(0);
  const attempt = useRef<{ signature: string; key: string } | null>(null);

  // Next.js keeps this page, hidden, after you leave. Start afresh next time.
  useLayoutEffect(
    () => () => {
      setProblem(null);
      setChosen(null);
    },
    [],
  );

  const today = dateIST(new Date(now));
  const times = timesOn(slot.date, hours, new Date(now));
  const free = tables.filter((table) => table.state === "free");
  // With one free table there is nothing to choose.
  const selected = free.find((table) => table.id === chosen)?.id ?? (free.length === 1 ? free[0].id : null);

  const look = (next: Slot) => {
    setSlot(next);
    const request = ++latest.current;
    startChecking(async () => {
      const found = await checkTables(next).catch(() => null);
      // A slower, older answer must not replace a newer one.
      if (request !== latest.current) return;
      if (found) setTables(found);
      else setProblem({ message: "The tables could not be checked. Try again." });
    });
  };
  const change = (part: Partial<Slot>) => {
    setProblem(null);
    const next = { ...slot, ...part };
    const open = timesOn(next.date, hours, new Date(now));
    look({ ...next, time: open.includes(next.time) ? next.time : (open[0] ?? "") });
  };

  const submit = (form: HTMLFormElement) => {
    if (!selected) {
      setProblem({ message: "Choose a free table." });
      return;
    }
    const data = new FormData(form);
    const signature = JSON.stringify([slot, selected]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: newKey() };
    setProblem(null);

    startTransition(async () => {
      try {
        const result = await bookTable({
          key: attempt.current!.key,
          ...slot,
          tableId: selected,
          name: String(data.get("name") ?? ""),
          phone: String(data.get("phone") ?? ""),
          occasion: String(data.get("occasion") ?? ""),
          requests: String(data.get("requests") ?? ""),
          marketing: data.get("marketing") === "on",
        });
        if (result.ok) {
          attempt.current = null;
          router.push(`/booking/${result.token}`);
          return;
        }
        setProblem({ message: result.message, fields: result.fieldErrors });
        if (result.taken) {
          setChosen(null);
          look(slot);
        }
      } catch {
        setProblem({ message: "The booking could not be sent. Check your connection and try again." });
      }
    });
  };

  return (
    <form
      noValidate
      aria-label="Book a table"
      className="grid items-start gap-4 lg:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget);
      }}
    >
      <div className={CARD}>
        <h2 className={`${TITLE} flex items-center gap-3`}>
          <ArtIcon art="calendar" size={48} />
          When and how many?
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Date">
            {(props) => (
              <input
                {...props}
                type="date"
                className={INPUT}
                value={slot.date}
                min={today}
                max={addDays(today, 59)}
                onChange={(event) => event.target.value && change({ date: event.target.value })}
              />
            )}
          </Field>
          <Field label="Time">
            {(props) => (
              <select {...props} className={INPUT} value={slot.time} onChange={(event) => change({ time: event.target.value })}>
                {times.map((time) => (
                  <option key={time} value={time}>
                    {formatTime(time)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Guests">
            {(props) => (
              <select {...props} className={INPUT} value={slot.guests} onChange={(event) => change({ guests: Number(event.target.value) })}>
                {Array.from({ length: maxGuests }, (_, i) => i + 1).map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2" aria-busy={checking}>
          <legend className="mb-2 text-sm font-bold">{tables.length === 1 ? "Your table" : "Choose your table"}</legend>
          {times.length === 0 ? (
            <p>No times are left on this day. Choose another date.</p>
          ) : (
            <>
              <FloorPlan tables={tables} selected={selected} onSelect={setChosen} />
              <p role="status" className="text-sm font-semibold">
                {checking
                  ? "Checking…"
                  : free.length === 0
                    ? "No table is free then. Try another time."
                    : `${free.length} ${free.length === 1 ? "table is" : "tables are"} free on ${formatWhen(startsAt(slot.date, slot.time))}.`}
              </p>
            </>
          )}
        </fieldset>
      </div>

      <div className={CARD}>
        <h2 className={`${TITLE} flex items-center gap-3`}>
          <ArtIcon art="people" size={48} />
          Who is coming?
        </h2>
        <Field label="Your name" error={problem?.fields?.name}>
          {(props) => <input {...props} className={INPUT} name="name" autoComplete="name" maxLength={60} />}
        </Field>
        <Field label="Mobile number" error={problem?.fields?.phone}>
          {(props) => <input {...props} className={INPUT} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} />}
        </Field>
        <Field label="Occasion (optional)">
          {(props) => (
            <select {...props} className={INPUT} name="occasion" defaultValue="">
              <option value="">None</option>
              {OCCASIONS.map((occasion) => (
                <option key={occasion}>{occasion}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Requests (optional)" error={problem?.fields?.requests}>
          {(props) => <textarea {...props} className={`${INPUT} h-20 py-3`} name="requests" maxLength={300} />}
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="marketing" className="size-5 shrink-0 accent-leaf" />
          Send me offers from FOOD CODE (optional)
        </label>
        <p role="alert" className="font-semibold text-chili empty:hidden">
          {pending ? "" : problem?.message}
        </p>
        <button
          type="submit"
          disabled={pending || checking || !selected || !slot.time}
          className="min-h-14 rounded-full bg-leaf text-lg font-bold text-ink uppercase hover:bg-gold disabled:opacity-50"
        >
          {pending ? "Booking…" : "Book table"}
        </button>
        <p className="text-sm text-ink/70">We confirm every booking. Please keep the link on the next page.</p>
      </div>
    </form>
  );
}
