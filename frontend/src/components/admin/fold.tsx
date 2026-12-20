/** Forms that stay folded until they are wanted, so a screen shows its list first. */
import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const SUMMARY = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

/** One line of a list, with its form behind a button. */
export function EditRow({ summary, label = "Edit", children }: { summary: ReactNode; label?: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className={cn(SUMMARY, "flex min-h-11 items-center gap-3")}>
        <span className="min-w-0 flex-1">{summary}</span>
        <span className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}>
          <span className="group-open:hidden">{label}</span>
          <span className="hidden group-open:inline">Close</span>
        </span>
      </summary>
      <div className="flex flex-col gap-2 pt-3">{children}</div>
    </details>
  );
}

/** A button that opens the form for adding something. It stays open for the next one. */
export function AddPanel({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  return (
    <details className="flex flex-col">
      <summary className={cn(SUMMARY, buttonVariants(), "w-fit")}>
        <Plus aria-hidden="true" /> {label}
      </summary>
      <Card className="mt-3">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </details>
  );
}
