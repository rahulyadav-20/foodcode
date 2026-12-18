import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/fields";
import { PeriodTabs } from "@/components/admin/sub-nav";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { periodFor, periodRange } from "@/lib/reports/periods";
import { createClient } from "@/lib/supabase/server";
import { checkInOrOut, fixAttendance } from "./actions";

export const metadata: Metadata = { title: "Attendance" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" });
/** For a date and time box, in Indian time. */
const forInput = (iso: string) =>
  new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16).replace(" ", "T");

const hours = (from: string, to: string) => {
  const minutes = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export default async function AttendancePage({ searchParams }: PageProps<"/admin/attendance">) {
  const staff = await requireStaff();
  const manages = can(staff.role, "manageGrowth");
  const period = periodFor((await searchParams).period);
  const supabase = await createClient();
  const [open, shifts] = await Promise.all([
    supabase.from("attendance").select("clock_in").eq("staff_id", staff.id).is("clock_out", null).maybeSingle(),
    // The database shows other people's only to the owner and manager.
    supabase
      .from("attendance")
      .select("id, staff_name, clock_in, clock_out, edited_by")
      .gte("clock_in", periodRange(period.days).from)
      .order("clock_in", { ascending: false }),
  ]);
  if (open.error || shifts.error) throw new Error("Attendance could not be read.");
  const inSince = open.data?.clock_in;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Attendance</h1>
      <ActionForm action={checkInOrOut} key={inSince ?? "out"} className="flex flex-col items-start gap-2 rounded-xl border p-4">
        <p className="font-semibold">{inSince ? `You checked in at ${clock.format(new Date(inSince))}.` : "You are not checked in."}</p>
        <input type="hidden" name="do" value={inSince ? "out" : "in"} />
        <SubmitButton size="lg" variant={inSince ? "outline" : "default"}>
          {inSince ? "Check out" : "Check in"}
        </SubmitButton>
        <FormMessage />
      </ActionForm>

      <PeriodTabs path="/admin/attendance" current={period.key} />
      <section aria-label="Shifts" className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-extrabold">{manages ? "Everyone's shifts" : "Your shifts"}</h2>
        {shifts.data.length === 0 ? <p className="text-muted-foreground">No shifts in this period.</p> : null}
        <ul className="divide-y rounded-xl border empty:hidden">
          {shifts.data.map((shift) => (
            <li key={shift.id} className="flex flex-col gap-1 p-3">
              <p className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">{shift.staff_name}</span>
                <span className="tabular-nums">{shift.clock_out ? hours(shift.clock_in, shift.clock_out) : "Still in"}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {when.format(new Date(shift.clock_in))} to {shift.clock_out ? when.format(new Date(shift.clock_out)) : "now"}
                {shift.edited_by ? " · corrected" : ""}
              </p>
              {manages ? (
                <details>
                  <summary className="min-h-10 cursor-pointer text-sm underline">Correct times</summary>
                  <ActionForm
                    action={fixAttendance}
                    key={`${shift.clock_in}:${shift.clock_out}`}
                    className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                  >
                    <input type="hidden" name="id" value={shift.id} />
                    <TextField label="Came in" name="in" type="datetime-local" defaultValue={forInput(shift.clock_in)} required />
                    <TextField label="Left" name="out" type="datetime-local" defaultValue={shift.clock_out ? forInput(shift.clock_out) : ""} required />
                    <SubmitButton size="sm" variant="outline">
                      Save times
                    </SubmitButton>
                    <FormMessage className="sm:col-span-3" />
                  </ActionForm>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
