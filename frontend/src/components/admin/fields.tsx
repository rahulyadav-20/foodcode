import { useId, type ComponentProps, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { FieldError } from "./action-form";

/*
 * Labelled form controls. Each shows the server's error for its own name.
 * The ids are generated, so the same form can appear many times on a page.
 */

type Wrap = { label: string; name: string; hint?: string; className?: string };

function Field({
  id,
  label,
  name,
  hint,
  className,
  children,
}: Wrap & { id: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      <FieldError name={name} />
    </div>
  );
}

export function TextField({
  label,
  name,
  hint,
  className,
  ...props
}: Wrap & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <Field id={id} label={label} name={name} hint={hint} className={className}>
      <Input id={id} name={name} {...props} />
    </Field>
  );
}

export function TextAreaField({
  label,
  name,
  hint,
  className,
  ...props
}: Wrap & ComponentProps<typeof Textarea>) {
  const id = useId();
  return (
    <Field id={id} label={label} name={name} hint={hint} className={className}>
      <Textarea id={id} name={name} {...props} />
    </Field>
  );
}

export function SelectField({
  label,
  name,
  hint,
  className,
  children,
  ...props
}: Wrap & Omit<ComponentProps<typeof NativeSelect>, "className">) {
  const id = useId();
  return (
    <Field id={id} label={label} name={name} hint={hint} className={className}>
      <NativeSelect id={id} name={name} className="w-full" {...props}>
        {children}
      </NativeSelect>
    </Field>
  );
}

export function CheckboxField({
  label,
  name,
  ...props
}: { label: string; name: string } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
      <input type="checkbox" name={name} className="size-5 accent-primary" {...props} />
      {label}
    </label>
  );
}
