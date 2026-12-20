import type { Metadata } from "next";
import { Fragment } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { CheckboxField, TextField } from "@/components/admin/fields";
import { EditRow } from "@/components/admin/fold";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createCategory, deleteCategory, updateCategory } from "./actions";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requirePermission("manageMenu");
  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("*, menu_items(count)")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Categories could not be read.");

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Categories</h1>

      {categories.length === 0 ? (
        <p className="text-muted-foreground">There are no categories yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {categories.map((category) => {
            const dishes = category.menu_items[0]?.count ?? 0;
            return (
              <li key={category.id} className="p-3" data-category={category.name}>
                <EditRow
                  summary={
                    <>
                      <span className="block font-semibold">{category.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        {dishes} {dishes === 1 ? "dish" : "dishes"}
                        {category.is_active ? null : <Badge variant="outline">Hidden</Badge>}
                      </span>
                    </>
                  }
                >
                  <ActionForm
                    action={updateCategory}
                    className="grid gap-3 sm:grid-cols-[2fr_1fr_auto_auto] sm:items-end"
                  >
                    <input type="hidden" name="id" value={category.id} />
                    <Fragment key={category.updated_at}>
                      <TextField
                        label="Category name"
                        name="name"
                        defaultValue={category.name}
                        maxLength={60}
                        required
                      />
                      <TextField
                        label="Position"
                        name="sortOrder"
                        type="number"
                        min={0}
                        max={9999}
                        defaultValue={category.sort_order}
                      />
                      <CheckboxField label="Show" name="isActive" defaultChecked={category.is_active} />
                    </Fragment>
                    <SubmitButton size="sm">Save</SubmitButton>
                    <FormMessage className="sm:col-span-4" />
                  </ActionForm>
                  {dishes === 0 ? (
                    <div>
                      <ConfirmAction
                        action={deleteCategory}
                        fields={{ id: category.id }}
                        label="Delete"
                        title={`Delete ${category.name}?`}
                        description="This category has no dishes."
                        triggerVariant="ghost"
                      />
                    </div>
                  ) : null}
                </EditRow>
              </li>
            );
          })}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add category</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm
            action={createCategory}
            resetOnSuccess
            className="grid gap-3 sm:grid-cols-[2fr_1fr_auto_auto] sm:items-end"
            aria-label="Add category"
          >
            <TextField label="New category name" name="name" maxLength={60} required />
            <TextField
              label="Position"
              name="sortOrder"
              type="number"
              min={0}
              max={9999}
              defaultValue={100}
            />
            <CheckboxField label="Show" name="isActive" defaultChecked />
            <SubmitButton size="sm" pendingText="Adding…">
              Add
            </SubmitButton>
            <FormMessage className="sm:col-span-4" />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
