import { CheckboxField, TextAreaField, TextField } from "@/components/admin/fields";
import { paiseToInput } from "@/lib/money";
import type { Tables } from "@/lib/supabase/database.types";
import { FeastItemsField, type FeastRow } from "./feast-items-field";

export function FeastFields({
  dishes,
  feast,
  rows = [],
}: {
  dishes: { id: string; name: string }[];
  feast?: Tables<"feasts">;
  rows?: FeastRow[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Name" name="name" defaultValue={feast?.name} maxLength={80} required />
      <TextField
        label="Price (₹)"
        name="price"
        inputMode="decimal"
        defaultValue={feast ? paiseToInput(feast.price_paise) : ""}
        required
      />
      <TextField
        label="Serves"
        name="serves"
        defaultValue={feast?.serves}
        maxLength={40}
        hint="For example: Serves 2–3"
      />
      <TextField label="Label (optional)" name="tag" defaultValue={feast?.tag ?? ""} maxLength={30} />
      <div className="sm:col-span-2">
        <FeastItemsField dishes={dishes} initial={rows} />
      </div>
      <TextAreaField
        label="What the customer reads (one line each)"
        name="includes"
        defaultValue={feast?.includes.join("\n")}
        hint="You can mention sides that are not dishes, such as chutney."
        rows={4}
        className="sm:col-span-2"
      />
      <TextField
        label="Position"
        name="sortOrder"
        type="number"
        min={0}
        max={9999}
        defaultValue={feast?.sort_order ?? 100}
      />
      <div className="flex flex-col">
        <CheckboxField label="Show on the menu" name="isActive" defaultChecked={feast?.is_active ?? true} />
        <CheckboxField label="Sold out" name="isSoldOut" defaultChecked={feast?.is_sold_out ?? false} />
      </div>
    </div>
  );
}
