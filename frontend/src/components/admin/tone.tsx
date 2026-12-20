import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import type { Art } from "@/lib/art";
import { TONE, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { ArtIcon } from "./art-icon";

/** A state in words, with a dot of its colour. */
export function ToneBadge({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(TONE[tone], "inline-flex items-center gap-1.5 rounded-full border border-tone/50 bg-tone/15 px-2.5 py-0.5 text-xs font-semibold", className)}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-tone" />
      {children}
    </span>
  );
}

/** The heading over a column of orders or bookings. */
export function ToneHeading({ tone, title, count }: { tone: Tone; title: string; count: number }) {
  return (
    <h2 className={cn(TONE[tone], "tone-wash rounded-lg border-l-4 border-tone px-3 py-2 font-heading text-lg font-extrabold")}>
      {title} {count ? <span className="text-muted-foreground">({count})</span> : null}
    </h2>
  );
}

/** A picture on a soft square of its colour. */
function ArtChip({ art, size, className }: { art: Art; size: number; className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-2xl bg-card p-1.5 shadow-md ring-1 ring-tone/30", className)}>
      <ArtIcon art={art} size={size} />
    </span>
  );
}

/** One number on its own. It is filled in only when there is something to look at. */
export function StatTile({
  tone,
  art,
  label,
  value,
  note,
  lit = true,
  figure,
  large = false,
}: {
  tone: Tone;
  art: Art;
  label: string;
  value: ReactNode;
  note?: ReactNode;
  lit?: boolean;
  /** Marks the tile for finding it again. */
  figure?: string;
  large?: boolean;
}) {
  return (
    <Card data-figure={figure} className={cn(TONE[tone], "h-full border-t-4 border-tone", lit && "tone-wash")}>
      <CardContent className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-start justify-between gap-2 text-sm font-semibold text-muted-foreground">
            {label}
            {large ? null : <ArtChip art={art} size={44} className="-mt-1" />}
          </p>
          <p className={cn("font-heading font-extrabold", large ? "text-4xl" : "text-3xl")}>{value}</p>
          {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
        </div>
        {large ? <ArtChip art={art} size={72} /> : null}
      </CardContent>
    </Card>
  );
}
