/** The buttons that open and close the shop, and start and stop delivery. */
import Link from "next/link";
import type { ReactNode } from "react";

import { setDeliveryPaused, setPaused } from "@/app/admin/(panel)/orders/actions";
import { areaText, deliveryFrom, hasArea } from "@/lib/delivery";
import { createClient } from "@/lib/supabase/server";
import { TONE, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";

type PanelProps = { name: string; tone: Tone; title: string; note: ReactNode; compact?: boolean; children?: ReactNode };

/** Compact is one short line. It keeps its note only when something is off. */
function Panel({ name, tone, title, note, compact, children }: PanelProps) {
  return (
    <div
      role="group"
      aria-label={name}
      className={cn(TONE[tone], "tone-wash flex flex-wrap items-center gap-3 rounded-xl border border-l-4 border-tone p-3", compact && "gap-2 py-1.5")}
    >
      <div className={cn("min-w-0 flex-1 basis-40", compact && "basis-32")}>
        <p className={cn("font-heading text-lg font-extrabold", compact && "text-base")}>{title}</p>
        {compact && tone === "good" ? null : <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  );
}

/** One line for something that has not been set up yet. */
type NoteProps = { name: string; tone: Tone; text: string; className?: string; children?: ReactNode };

export function SetUpNote({ name, tone, text, className, children }: NoteProps) {
  return (
    <div
      role="group"
      aria-label={name}
      className={cn(TONE[tone], "tone-wash flex min-h-11 flex-wrap items-center gap-x-2 rounded-xl border border-l-4 border-tone px-3 text-sm", className)}
    >
      <span className="font-semibold">{text}</span>
      {children}
    </div>
  );
}

function Toggle({ action, paused, label }: { action: typeof setPaused; paused: boolean; label: string }) {
  return (
    <ActionForm action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="paused" value={String(!paused)} />
      <SubmitButton variant={paused ? "default" : "outline"} pendingText="Working…">
        {label}
      </SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}

export async function ShopSwitches({ canChange, compact }: { canChange: boolean; compact?: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", ["ordering_paused", "delivery_paused", "opening_hours", "delivery"]);
  if (error) throw new Error("The shop's settings could not be read.");
  const value = (key: string) => data.find((row) => row.key === key)?.value ?? null;

  const closed = value("ordering_paused") === true;
  const hours = value("opening_hours") as { enforce?: boolean } | null;
  // Only if the owner asked for the hours to close the site too.
  let outsideHours = false;
  if (!closed && hours?.enforce) {
    const open = await supabase.rpc("is_open", { p_hours: hours, p_at: new Date().toISOString() });
    outsideHours = open.data === false;
  }
  const delivery = deliveryFrom(value("delivery"));
  const stopped = value("delivery_paused") === true;

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Panel
        compact={compact}
        name="Shop"
        tone={closed ? "critical" : outsideHours ? "warning" : "good"}
        title={closed ? "Shop is closed" : outsideHours ? "Closed by opening hours" : "Shop is open"}
        note={
          closed ? (
            "The website takes no orders. Counter orders still work."
          ) : outsideHours ? (
            <>
              It opens by itself.{" "}
              {canChange ? (
                <Link href="/admin/website" className="underline">
                  Change the hours
                </Link>
              ) : null}
            </>
          ) : (
            "The website is taking orders."
          )
        }
      >
        {canChange ? <Toggle action={setPaused} paused={closed} label={closed ? "Open shop" : "Close shop"} /> : null}
      </Panel>

      {hasArea(delivery) ? (
        <Panel
          compact={compact}
          name="Delivery"
          tone={stopped ? "critical" : closed || outsideHours ? "quiet" : "good"}
          title={stopped ? "Delivery is off" : "Delivery is on"}
          note={
            stopped
              ? "Takeaway and dine-in still work."
              : closed || outsideHours
                ? "It starts when the shop opens."
                : `We deliver ${areaText(delivery)}.`
          }
        >
          {canChange ? (
            <Toggle action={setDeliveryPaused} paused={stopped} label={stopped ? "Start delivery" : "Stop delivery"} />
          ) : null}
        </Panel>
      ) : compact ? null : (
        <SetUpNote name="Delivery" tone="quiet" text="Delivery is not set up." className="md:self-center">
          {canChange ? (
            <Link href="/admin/settings" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Set it up
            </Link>
          ) : (
            <span className="text-muted-foreground">The owner sets it up under Settings.</span>
          )}
        </SetUpNote>
      )}
    </div>
  );
}
