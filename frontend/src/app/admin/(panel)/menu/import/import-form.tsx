"use client";

import { FileUp, Loader2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CSV_EXAMPLE, type ReviewRow } from "@/lib/menu-import";
import { shrinkImage } from "@/lib/shrink-image";
import { cn } from "@/lib/utils";
import { addMenuDishes, readMenu } from "./actions";

type Row = { id: number; use: boolean; category: string; name: string; diet: "veg" | "non_veg"; full: string; half: string };

const toRows = (rows: ReviewRow[]): Row[] =>
  rows.map((row, id) => ({
    id,
    use: row.full !== null,
    category: row.category,
    name: row.name,
    diet: row.diet,
    full: row.full === null ? "" : String(row.full),
    half: row.half === null ? "" : String(row.half),
  }));

const price = (value: string) => {
  const n = Number(value.replace(/[₹,\s]/g, ""));
  return value.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

export function ImportForm({ photoReading, sections }: { photoReading: boolean; sections: string[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [reading, startReading] = useTransition();
  const [adding, startAdding] = useTransition();
  const picker = useRef<HTMLInputElement>(null);

  const chosen = rows.filter((row) => row.use);
  const problems = chosen.filter((row) => !row.name.trim() || !row.category.trim() || price(row.full) === null).length;

  const read = () => {
    const file = picker.current?.files?.[0];
    if (!file) {
      setMessage({ ok: false, text: "Choose a file first." });
      return;
    }
    setMessage(null);
    startReading(async () => {
      try {
        const upload = new FormData();
        // A phone photo is far bigger than a menu needs.
        upload.set("file", file.type.startsWith("image/") ? await shrinkImage(file) : file);
        const result = await readMenu(upload);
        if (!result.ok) {
          setMessage({ ok: false, text: result.message });
          return;
        }
        setRows(toRows(result.rows));
        setNotes(result.notes);
      } catch {
        setMessage({ ok: false, text: "The file could not be sent. Check the connection and try again." });
      }
    });
  };

  const add = () => {
    setMessage(null);
    startAdding(async () => {
      try {
        const result = await addMenuDishes(
          chosen.map((row) => ({
            category: row.category,
            name: row.name,
            diet: row.diet,
            full: price(row.full),
            half: price(row.half),
          })),
        );
        if (!result.ok) {
          setMessage({ ok: false, text: result.message });
          return;
        }
        const parts = [`Added ${result.added} ${result.added === 1 ? "dish" : "dishes"}`];
        if (result.newCategories) parts.push(`${result.newCategories} new ${result.newCategories === 1 ? "section" : "sections"}`);
        if (result.skipped) parts.push(`${result.skipped} already on the menu, left as they are`);
        setMessage({ ok: true, text: `${parts.join(", ")}.` });
        setRows([]);
        setNotes([]);
        if (picker.current) picker.current.value = "";
      } catch {
        setMessage({ ok: false, text: "Nothing was added. Check the connection and try again." });
      }
    });
  };

  const change = (id: number, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Choose a file" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
        <label htmlFor="menu-file" className="font-semibold">
          {photoReading ? "Photo, PDF or CSV of your menu" : "CSV file of your menu"}
        </label>
        <Input
          id="menu-file"
          ref={picker}
          type="file"
          accept={photoReading ? "image/*,application/pdf,.csv,.tsv,text/csv" : ".csv,.tsv,text/csv"}
          className="h-auto py-2"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={read} disabled={reading || adding}>
            {reading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileUp aria-hidden="true" />}
            {reading ? "Reading the menu…" : "Read the menu"}
          </Button>
          <a
            className="text-sm underline underline-offset-4"
            download="menu-example.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_EXAMPLE)}`}
          >
            Download an example CSV
          </a>
        </div>
        {reading ? <p className="text-sm text-muted-foreground">A photo can take up to a minute.</p> : null}
        {!photoReading ? (
          <p className="text-sm text-muted-foreground">
            Reading a photo or PDF is switched off: it needs a Claude key (ANTHROPIC_API_KEY) in the website’s settings. A CSV
            file works without it. Columns: Category, Name, Diet, Half, Full.
          </p>
        ) : null}
      </section>

      <p
        role={message && !message.ok ? "alert" : "status"}
        className={cn("font-semibold empty:hidden", message?.ok ? "rounded-xl bg-[#1d7a34] p-3 text-white" : "text-destructive")}
      >
        {message?.text}
      </p>

      {rows.length ? (
        <section aria-label="Dishes found" className="flex flex-col gap-3">
          <h2 className="font-heading text-lg font-extrabold">
            {rows.length} {rows.length === 1 ? "dish" : "dishes"} found
          </h2>
          {notes.map((note) => (
            <p key={note} className="rounded-lg bg-muted p-2 text-sm">
              {note}
            </p>
          ))}
          <datalist id="menu-sections">
            {sections.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <ul className="flex flex-col gap-2">
            {rows.map((row) => {
              const missing = row.use && price(row.full) === null;
              return (
                <li key={row.id} data-import-row={row.name} className={cn("grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-[auto_1fr_1fr]", !row.use && "opacity-50")}>
                  <input
                    type="checkbox"
                    className="size-5 self-center accent-primary"
                    aria-label={`Add ${row.name}`}
                    checked={row.use}
                    onChange={(event) => change(row.id, { use: event.target.checked })}
                  />
                  <Input aria-label="Dish name" value={row.name} maxLength={80} onChange={(event) => change(row.id, { name: event.target.value })} />
                  <Input
                    aria-label="Section"
                    list="menu-sections"
                    value={row.category}
                    maxLength={60}
                    onChange={(event) => change(row.id, { category: event.target.value })}
                  />
                  <span className="hidden sm:block" />
                  <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                    <NativeSelect aria-label="Veg or non-veg" className="w-full" value={row.diet} onChange={(event) => change(row.id, { diet: event.target.value as Row["diet"] })}>
                      <option value="veg">Veg</option>
                      <option value="non_veg">Non-veg</option>
                    </NativeSelect>
                    <Input aria-label="Half price in rupees" inputMode="decimal" placeholder="Half ₹" value={row.half} onChange={(event) => change(row.id, { half: event.target.value })} />
                    <Input
                      aria-label="Full price in rupees"
                      inputMode="decimal"
                      placeholder="Full ₹"
                      aria-invalid={missing}
                      value={row.full}
                      onChange={(event) => change(row.id, { full: event.target.value })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-xl border bg-background p-3 shadow-lg">
            <Button type="button" onClick={add} disabled={adding || reading || chosen.length === 0 || problems > 0}>
              {adding ? "Adding…" : `Add ${chosen.length} ${chosen.length === 1 ? "dish" : "dishes"}`}
            </Button>
            {problems ? <p className="text-sm font-semibold text-destructive">{problems} still need a name, a section and a full price.</p> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
