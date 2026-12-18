"use client";

import type { ComponentProps, ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";

type Props = {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  title: string;
  description: string;
  triggerVariant?: ComponentProps<typeof Button>["variant"];
  /** Extra fields to fill in, such as a reason. */
  children?: ReactNode;
};

/** Asks before doing something that cannot be undone. */
export function ConfirmAction({
  action,
  fields,
  label,
  title,
  description,
  triggerVariant = "destructive",
  children,
}: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button type="button" variant={triggerVariant} size="sm" />}>
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <ActionForm action={action} className="flex flex-col gap-3">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {children}
          <FormMessage />
          <div className="flex justify-end gap-2">
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <SubmitButton variant="destructive" pendingText="Working…">
              {label}
            </SubmitButton>
          </div>
        </ActionForm>
      </AlertDialogContent>
    </AlertDialog>
  );
}
