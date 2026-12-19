"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";

/** What has been typed, in small letters. */
const Query = createContext("");

const matches = (names: string[], query: string) => names.some((name) => name.toLowerCase().includes(query));

/** A search box that narrows a list the server has already drawn. */
export function FilterBox({ label, names, children }: { label: string; names: string[]; children: ReactNode }) {
  const [text, setText] = useState("");
  const query = text.trim().toLowerCase();

  return (
    <Query value={query}>
      <Input type="search" aria-label={label} placeholder={label} value={text} onChange={(event) => setText(event.target.value)} />
      {children}
      {query && !matches(names, query) ? (
        <p role="status" className="text-muted-foreground">
          Nothing matches “{text.trim()}”.
        </p>
      ) : null}
    </Query>
  );
}

/** Shown when one of its names holds what was typed. */
export function Filterable({ names, children }: { names: string[]; children: ReactNode }) {
  return matches(names, useContext(Query)) ? children : null;
}
