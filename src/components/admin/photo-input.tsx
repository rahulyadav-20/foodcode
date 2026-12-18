"use client";

import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_PHOTO_BYTES } from "@/lib/images";

const TOO_BIG = "This photo is larger than 3 MB. Choose a smaller one.";

/**
 * Stops a large photo before it is sent. The server refuses oversized requests
 * outright, so it could not explain the problem. It checks the file again too.
 */
export function PhotoInput({ label }: { label: string }) {
  const id = useId();
  const [error, setError] = useState("");

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name="photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="py-2.5"
        required
        onChange={(event) => {
          const file = event.target.files?.[0];
          const message = file && file.size > MAX_PHOTO_BYTES ? TOO_BIG : "";
          // A custom validity message stops the form from being submitted.
          event.target.setCustomValidity(message);
          setError(message);
        }}
        onInvalid={(event) => setError(event.currentTarget.validationMessage)}
      />
      <p className="text-sm text-muted-foreground">
        JPEG, PNG or WebP, up to 3 MB. Use only photos you own or may use.
      </p>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
