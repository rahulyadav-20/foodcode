"use client";

import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_PHOTO_BYTES } from "@/lib/images";
import { shrinkImage, SMALL_ENOUGH } from "@/lib/shrink-image";

const TOO_BIG = "This photo is larger than 3 MB. Choose a smaller one.";

/**
 * Makes a large photo small before it is sent, and stops one that is still too
 * big: the server refuses oversized requests outright, so it could not explain
 * the problem. It checks the file again too.
 */
export function PhotoInput({ label }: { label: string }) {
  const id = useId();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const check = async (input: HTMLInputElement) => {
    let file = input.files?.[0];
    setNote("");
    if (file && file.size > SMALL_ENOUGH) {
      // Holds the form back until the smaller copy is in place.
      input.setCustomValidity("The photo is still being prepared.");
      setNote("Preparing the photo…");
      const smaller = await shrinkImage(file);
      // Another file may have been chosen meanwhile.
      if (input.files?.[0] !== file) return;
      if (smaller !== file) {
        const list = new DataTransfer();
        list.items.add(smaller);
        input.files = list.files;
        file = smaller;
      }
      setNote(smaller.size > MAX_PHOTO_BYTES ? "" : "The photo is ready to upload.");
    }
    const message = file && file.size > MAX_PHOTO_BYTES ? TOO_BIG : "";
    // A custom validity message stops the form from being submitted.
    input.setCustomValidity(message);
    setError(message);
  };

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
        onChange={(event) => void check(event.target)}
        onInvalid={(event) => setError(event.currentTarget.validationMessage)}
      />
      <p className="text-sm text-muted-foreground">
        JPEG, PNG or WebP. Large photos are made smaller for you. Use only photos you own or may use.
      </p>
      <p role="status" className="text-sm font-semibold empty:hidden">
        {note}
      </p>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
