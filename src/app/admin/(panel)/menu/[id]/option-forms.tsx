import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paiseToInput } from "@/lib/money";
import type { Tables } from "@/lib/supabase/database.types";
import { addOption, deleteOption, updateOption } from "../actions";

function OptionFields({ option }: { option?: Tables<"item_options"> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_1fr_auto] sm:items-start">
      <SelectField label="Type" name="kind" defaultValue={option?.kind ?? "addon"}>
        <option value="addon">Add-on (adds to price)</option>
        <option value="size">Size (replaces price)</option>
      </SelectField>
      <TextField label="Option name" name="name" defaultValue={option?.name} maxLength={60} required />
      <TextField
        label="Option price (₹)"
        name="price"
        inputMode="decimal"
        defaultValue={option ? paiseToInput(option.price_paise) : ""}
        required
      />
      <CheckboxField
        label="Available"
        name="isAvailable"
        defaultChecked={option?.is_available ?? true}
      />
    </div>
  );
}

export function OptionForms({
  itemId,
  options,
}: {
  itemId: string;
  options: Tables<"item_options">[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sizes and add-ons</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {options.length === 0 ? (
          <p className="text-muted-foreground">
            This dish has no sizes or add-ons. It is sold at the price above.
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {options.map((option) => (
              <li key={option.id} className="flex flex-col gap-2 py-3" data-option={option.name}>
                <ActionForm action={updateOption} className="flex flex-col gap-2">
                  <input type="hidden" name="id" value={option.id} />
                  <OptionFields key={option.updated_at} option={option} />
                  <div className="flex flex-wrap items-center gap-2">
                    <SubmitButton size="sm">Save option</SubmitButton>
                    <FormMessage />
                  </div>
                </ActionForm>
                <div>
                  <ConfirmAction
                    action={deleteOption}
                    fields={{ id: option.id }}
                    label="Remove option"
                    title={`Remove ${option.name}?`}
                    description="Customers will no longer be able to choose it."
                    triggerVariant="ghost"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t pt-4">
          <h3 className="mb-2 font-semibold">New size or add-on</h3>
          <ActionForm action={addOption} resetOnSuccess className="flex flex-col gap-2">
            <input type="hidden" name="itemId" value={itemId} />
            <OptionFields />
            <FormMessage />
            <SubmitButton size="sm" className="self-start" pendingText="Adding…">
              Add option
            </SubmitButton>
          </ActionForm>
        </div>
      </CardContent>
    </Card>
  );
}
