"use client";

import { useLayoutEffect, useState } from "react";

import { FieldError } from "@/components/admin/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

export type FeastRow = { itemId: string; quantity: number };

/** A list of dishes and quantities that can grow and shrink. */
export function FeastItemsField({
  dishes,
  initial,
}: {
  dishes: { id: string; name: string }[];
  initial: FeastRow[];
}) {
  const [start] = useState(() =>
    (initial.length ? initial : [{ itemId: "", quantity: 1 }]).map((row, key) => ({ ...row, key })),
  );
  const [rows, setRows] = useState(start);
  const [nextKey, setNextKey] = useState(start.length);

  // Leaving the page discards rows that were added or removed but not saved.
  useLayoutEffect(() => () => setRows(start), [start]);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Dishes in this feast</legend>
      {rows.map((row, index) => (
        <div key={row.key} className="flex flex-wrap items-center gap-2 rounded-xl border p-2 sm:flex-nowrap sm:border-0 sm:p-0">
          <NativeSelect
            name="itemId"
            aria-label={`Dish ${index + 1}`}
            defaultValue={row.itemId}
            className="w-full min-w-0 sm:w-auto sm:flex-1"
          >
            <option value="">Choose a dish</option>
            {dishes.map((dish) => (
              <option key={dish.id} value={dish.id}>
                {dish.name}
              </option>
            ))}
          </NativeSelect>
          <Input
            name="quantity"
            type="number"
            min={1}
            max={20}
            defaultValue={row.quantity}
            aria-label={`Quantity of dish ${index + 1}`}
            className="w-20 shrink-0"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove dish ${index + 1}`}
            disabled={rows.length === 1}
            onClick={() => setRows(rows.filter((other) => other.key !== row.key))}
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => {
          setRows([...rows, { itemId: "", quantity: 1, key: nextKey }]);
          setNextKey(nextKey + 1);
        }}
      >
        Add another dish
      </Button>
      <FieldError name="items" />
    </fieldset>
  );
}
