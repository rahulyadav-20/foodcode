"use client";

import { Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { UNITS, type Unit } from "@/lib/inventory";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { newKey } from "@/lib/new-key";
import { cn } from "@/lib/utils";
import { recordPurchase } from "../actions";

type Line = { id: number; ingredientId: string; quantity: string; cost: string };

const empty = (id: number): Line => ({ id, ingredientId: "", quantity: "", cost: "" });

export function PurchaseForm({
  ingredients,
  suppliers,
  today,
}: {
  ingredients: { id: string; name: string; unit: Unit }[];
  suppliers: { id: string; name: string }[];
  today: string;
}) {
  const [lines, setLines] = useState<Line[]>([empty(1)]);
  const [supplierId, setSupplier] = useState("");
  const [boughtOn, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const nextId = useRef(2);

  // Next.js keeps this page, hidden, after you leave. An old message must go.
  useLayoutEffect(() => () => setResult(null), []);

  const change = (id: number, values: Partial<Line>) => {
    setResult(null);
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...values } : line)));
  };
  const total = lines.reduce((sum, line) => sum + (rupeesToPaise(line.cost.trim() || "0") ?? 0), 0);

  const submit = () => {
    const signature = JSON.stringify([lines, supplierId, boughtOn, note]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: newKey() };
    setResult(null);
    startTransition(async () => {
      try {
        const saved = await recordPurchase({
          key: attempt.current!.key,
          supplierId: supplierId || null,
          boughtOn,
          note,
          lines: lines
            .filter((line) => line.ingredientId || line.quantity || line.cost)
            .map(({ ingredientId, quantity, cost }) => ({ ingredientId, quantity, cost })),
        });
        if (!saved.ok) {
          setResult(saved);
          return;
        }
        attempt.current = null;
        setLines([empty(nextId.current++)]);
        setNote("");
        setResult({ ok: true, message: "Purchase saved and stock added." });
      } catch {
        setResult({ ok: false, message: "Not saved. Check the connection and press the button again." });
      }
    });
  };

  return (
    <form
      aria-label="New purchase"
      noValidate
      className="flex flex-col gap-3 rounded-xl border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <h2 className="font-heading text-lg font-extrabold">New purchase</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchase-supplier">Supplier</Label>
          <NativeSelect id="purchase-supplier" className="w-full" value={supplierId} onChange={(e) => setSupplier(e.target.value)}>
            <option value="">Not noted</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchase-date">Bought on</Label>
          <Input id="purchase-date" type="date" value={boughtOn} max={today} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchase-note">Note</Label>
          <Input id="purchase-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {lines.map((line, i) => {
          const unit = ingredients.find((entry) => entry.id === line.ingredientId)?.unit;
          return (
            <li key={line.id} className="grid gap-2 border-t pt-2 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`line-${line.id}-item`}>Ingredient {i + 1}</Label>
                <NativeSelect
                  id={`line-${line.id}-item`}
                  className="w-full"
                  value={line.ingredientId}
                  onChange={(e) => change(line.id, { ingredientId: e.target.value })}
                >
                  <option value="">Choose</option>
                  {ingredients.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`line-${line.id}-qty`}>Quantity{unit ? ` (${UNITS[unit].big})` : ""}</Label>
                <Input id={`line-${line.id}-qty`} inputMode="decimal" value={line.quantity} onChange={(e) => change(line.id, { quantity: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`line-${line.id}-cost`}>Cost in ₹</Label>
                <Input id={`line-${line.id}-cost`} inputMode="decimal" value={line.cost} onChange={(e) => change(line.id, { cost: e.target.value })} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ingredient ${i + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((current) => current.filter((entry) => entry.id !== line.id))}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setLines((current) => [...current, empty(nextId.current++)])}>
        <Plus /> Another ingredient
      </Button>
      <p className="flex justify-between border-t pt-2 text-lg font-bold">
        <span>Total</span>
        <span className="tabular-nums">{formatPaise(total)}</span>
      </p>
      <p role={result && !result.ok ? "alert" : "status"} className={cn("font-semibold empty:hidden", result && !result.ok && "text-destructive")}>
        {pending ? "" : result?.message}
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save purchase"}
      </Button>
    </form>
  );
}
