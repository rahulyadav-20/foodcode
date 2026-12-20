import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/admin/fields";
import { paiseToInput } from "@/lib/money";
import { parsePlateArt, PLATE_KINDS, PLATE_LABELS } from "@/lib/plate-art";
import type { Tables } from "@/lib/supabase/database.types";

export function DishFields({
  categories,
  dish,
}: {
  categories: Pick<Tables<"categories">, "id" | "name">[];
  dish?: Tables<"menu_items">;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Name" name="name" defaultValue={dish?.name} maxLength={80} required />
      <TextField
        label="Price (₹)"
        name="price"
        inputMode="decimal"
        defaultValue={dish ? paiseToInput(dish.price_paise) : ""}
        hint="The full plate. Add a Half price under sizes."
        required
      />
      <SelectField label="Category" name="categoryId" defaultValue={dish?.category_id} required>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
      <SelectField label="Veg or non-veg" name="diet" defaultValue={dish?.diet ?? "veg"}>
        <option value="veg">Veg</option>
        <option value="non_veg">Non-veg</option>
      </SelectField>
      <TextAreaField
        label="Description"
        name="description"
        defaultValue={dish?.description}
        maxLength={400}
        className="sm:col-span-2"
      />
      <TextField
        label="Label (optional)"
        name="tag"
        defaultValue={dish?.tag ?? ""}
        maxLength={30}
        hint="For example: Chef special"
      />
      <TextField
        label="Position in category"
        name="sortOrder"
        type="number"
        min={0}
        max={9999}
        defaultValue={dish?.sort_order ?? 100}
        hint="Smaller numbers come first."
      />
      <SelectField
        label="Plate picture"
        name="plate"
        defaultValue={parsePlateArt(dish?.art)?.kind ?? "bowl"}
        hint="Shown until the dish has a photo."
      >
        {PLATE_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {PLATE_LABELS[kind]}
          </option>
        ))}
      </SelectField>
      <CheckboxField label="Show on the menu" name="isActive" defaultChecked={dish?.is_active ?? true} />
    </div>
  );
}
