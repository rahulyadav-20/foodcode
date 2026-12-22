"use client";

import { Mic, Minus, Plus, Square, X } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Choice } from "@/lib/site/cart";
import type { Catalog } from "@/lib/site/types";
import { TONE } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { parseOrder, type VoiceResult } from "@/lib/voice";

/*
 * Speak an order, or type what the customer said. The browser's own speech
 * service listens (Chrome and Safari); nothing is added to the bill until the
 * cashier has looked at what was understood and pressed Add.
 */

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this site in the browser, then try again.",
  "service-not-allowed": "The microphone is blocked. Allow it for this site in the browser, then try again.",
  "no-speech": "Nothing was heard. Press Speak and try again.",
  "audio-capture": "No microphone was found.",
  network: "Voice needs the internet. Check the connection.",
};

const LANGUAGES = [
  ["en-IN", "English / Hinglish"],
  ["hi-IN", "हिन्दी"],
] as const;

type Row = { qty: number; pick: number; skip: boolean };

export type SpokenAdd = { choice: Choice; qty: number }[];

export function VoiceOrder({ catalog, onAdd }: { catalog: Catalog; onAdd: (entries: SpokenAdd) => void }) {
  // The server cannot know whether this browser can listen.
  const supported = useSyncExternalStore(
    () => () => {},
    () => recognitionClass() !== undefined,
    () => false,
  );
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number][0]>("en-IN");
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<VoiceResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const said = useRef("");

  const read = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const parsed = parseOrder(clean, catalog);
    setResult(parsed);
    setRows(parsed.lines.map((line) => ({ qty: line.qty, pick: 0, skip: false })));
    setMessage(
      parsed.lines.length || parsed.unheard.length || parsed.soldOut.length
        ? ""
        : "No dish was understood. Say the name of a dish, with a number.",
    );
  };

  const start = () => {
    const Listener = recognitionClass();
    if (!Listener) return;
    setMessage("");
    setResult(null);
    setHeard("");
    said.current = "";
    const next = new Listener();
    next.lang = language;
    next.continuous = true;
    next.interimResults = true;
    next.onresult = (event) => {
      said.current = Array.from(event.results, (entry) => entry[0]?.transcript ?? "").join(" ");
      setHeard(said.current);
    };
    next.onerror = (event) => {
      if (event.error !== "aborted") setMessage(PROBLEMS[event.error] ?? "The voice service stopped. Try again, or type the order.");
    };
    next.onend = () => {
      setListening(false);
      recognition.current = null;
      if (said.current.trim()) read(said.current);
    };
    recognition.current = next;
    try {
      next.start();
      setListening(true);
    } catch {
      setMessage("Voice could not start. Try again.");
    }
  };

  const stop = () => recognition.current?.stop();

  const clear = () => {
    recognition.current?.abort();
    setResult(null);
    setRows([]);
    setHeard("");
    setMessage("");
  };

  const add = () => {
    if (!result) return;
    const entries = result.lines.flatMap((line, i) => {
      const row = rows[i];
      const option = line.options[row?.pick ?? 0];
      return row && !row.skip && option ? [{ choice: option.choice, qty: row.qty }] : [];
    });
    if (entries.length === 0) return;
    onAdd(entries);
    const count = entries.reduce((sum, entry) => sum + entry.qty, 0);
    setResult(null);
    setRows([]);
    setHeard("");
    setTyped("");
    setMessage(`Added ${count} ${count === 1 ? "item" : "items"} to the bill.`);
  };

  const change = (i: number, patch: Partial<Row>) => setRows((current) => current.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  // Plates, not dishes: two of one dish is 2.
  const toAdd = result ? result.lines.reduce((sum, _, i) => (rows[i] && !rows[i].skip ? sum + rows[i].qty : sum), 0) : 0;

  return (
    <section aria-label="Speak an order" className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        {supported ? (
          <Button
            type="button"
            variant={listening ? "destructive" : "default"}
            onClick={listening ? stop : start}
            aria-pressed={listening}
          >
            {listening ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
            {listening ? "Stop" : "Speak order"}
          </Button>
        ) : null}
        {supported ? (
          <NativeSelect
            aria-label="Language"
            size="default"
            className="w-auto"
            value={language}
            disabled={listening}
            onChange={(event) => setLanguage(event.target.value as typeof language)}
          >
            {LANGUAGES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        <form
          className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:min-w-64 sm:flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            read(typed);
          }}
        >
          <Input
            aria-label="Type what the customer said"
            placeholder={supported ? "or type: 2 chicken fried rice, 1 half veg hakka noodles" : "Type: 2 chicken fried rice, 1 half veg hakka noodles"}
            value={typed}
            maxLength={300}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button type="submit" variant="outline" disabled={!typed.trim()}>
            Read
          </Button>
        </form>
      </div>

      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground empty:hidden">
        {listening ? (heard ? `Hearing: “${heard}”` : "Listening… say the dishes, then press Stop.") : null}
      </p>
      <p role="status" className={cn("text-sm font-semibold empty:hidden", message.startsWith("Added") ? `${TONE.good} text-tone` : "text-destructive")}>
        {message}
      </p>

      {result && (result.lines.length || result.unheard.length || result.soldOut.length) ? (
        <div className="flex flex-col gap-2 border-t pt-2">
          {heard ? <p className="text-sm text-muted-foreground">Heard: “{heard}”</p> : null}
          <ul className="flex flex-col divide-y">
            {result.lines.map((line, i) => {
              const row = rows[i];
              if (!row) return null;
              const option = line.options[row.pick] ?? line.options[0]!;
              return (
                <li key={i} data-voice-line={option.name} className={cn("flex flex-wrap items-center gap-2 py-2", row.skip && "opacity-50")}>
                  <div className="min-w-0 flex-1">
                    {line.options.length > 1 ? (
                      <NativeSelect
                        aria-label={`Which dish was “${line.said}”?`}
                        className="w-full"
                        value={row.pick}
                        onChange={(event) => change(i, { pick: Number(event.target.value) })}
                      >
                        {line.options.map((entry, j) => (
                          <option key={j} value={j}>
                            {entry.name}
                            {entry.detail ? ` · ${entry.detail}` : ""}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <p className="font-semibold">
                        {option.name}
                        {option.detail ? <span className="font-normal text-muted-foreground"> · {option.detail}</span> : null}
                      </p>
                    )}
                    {!line.sure ? <p className={cn(TONE.warning, "text-sm font-semibold text-tone")}>Check this one: “{line.said}”</p> : null}
                  </div>
                  <Button type="button" variant="outline" size="sm" aria-label={`One less ${option.name}`} disabled={row.qty <= 1} onClick={() => change(i, { qty: row.qty - 1 })}>
                    <Minus />
                  </Button>
                  <span className="w-6 text-center font-bold tabular-nums">{row.qty}</span>
                  <Button type="button" variant="outline" size="sm" aria-label={`One more ${option.name}`} disabled={row.qty >= 20} onClick={() => change(i, { qty: row.qty + 1 })}>
                    <Plus />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" aria-label={`Leave out ${option.name}`} aria-pressed={row.skip} onClick={() => change(i, { skip: !row.skip })}>
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
          {result.soldOut.length ? <p className="text-sm font-semibold text-destructive">Sold out: {result.soldOut.join(", ")}</p> : null}
          {result.unheard.length ? (
            <p className="text-sm font-semibold text-destructive">Not found on the menu: {result.unheard.map((text) => `“${text}”`).join(", ")}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={add} disabled={toAdd === 0}>
              Add {toAdd || ""} to the bill
            </Button>
            <Button type="button" variant="outline" onClick={clear}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
      {!supported ? (
        <p className="text-sm text-muted-foreground">This browser cannot listen. Use Chrome or Safari to speak, or type above.</p>
      ) : null}
    </section>
  );
}
