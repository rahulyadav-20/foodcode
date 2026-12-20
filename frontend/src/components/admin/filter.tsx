"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** What has been typed, in small letters. */
const Query = createContext("");

const matches = (names: string[], query: string) => names.some((name) => name.toLowerCase().includes(query));

/** The one section chosen, or all of them. */
const Section = createContext<string | null>(null);

/** A search box, and section buttons if given, that narrow a list the server has already drawn. */
export function FilterBox({
  label,
  names,
  sections = [],
  children,
}: {
  label: string;
  names: string[];
  sections?: { id: string; name: string }[];
  children: ReactNode;
}) {
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const query = text.trim().toLowerCase();
  const chip = (id: string | null, name: string) => (
    <button
      key={id ?? "all"}
      type="button"
      aria-pressed={chosen === id}
      onClick={() => {
        setChosen(id);
        setText("");
      }}
      className={cn(
        "min-h-11 shrink-0 rounded-full border bg-card px-4 text-sm font-semibold whitespace-nowrap",
        chosen === id && !query && "border-primary bg-primary text-primary-foreground",
      )}
    >
      {name}
    </button>
  );

  return (
    <Query value={query}>
      <Input type="search" aria-label={label} placeholder={label} value={text} onChange={(event) => setText(event.target.value)} />
      {sections.length > 1 ? (
        <div role="group" aria-label="Sections" className="flex shrink-0 gap-2 overflow-x-auto pb-1">
          {chip(null, "All")}
          {sections.map((section) => chip(section.id, section.name))}
        </div>
      ) : null}
      {/* A search looks in every section. */}
      <Section value={query ? null : chosen}>{children}</Section>
      {query && !matches(names, query) ? (
        <p role="status" className="text-muted-foreground">
          Nothing matches “{text.trim()}”.
        </p>
      ) : null}
    </Query>
  );
}

/** Left out when another section is chosen. */
export function FilterSection({ id, names, children }: { id: string; names: string[]; children: ReactNode }) {
  const chosen = useContext(Section);
  return chosen && chosen !== id ? null : <Filterable names={names}>{children}</Filterable>;
}

/** Shown when one of its names holds what was typed. */
export function Filterable({ names, children }: { names: string[]; children: ReactNode }) {
  return matches(names, useContext(Query)) ? children : null;
}
