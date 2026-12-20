import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";

export function SoldOutToggle({
  action,
  id,
  name,
  soldOut,
  size = "sm",
  compact,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  id: string;
  name: string;
  soldOut: boolean;
  size?: React.ComponentProps<typeof Button>["size"];
  /** For a list, where room is short. */
  compact?: boolean;
}) {
  return (
    <ActionForm action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="soldOut" value={String(!soldOut)} />
      <SubmitButton
        size={size}
        variant={soldOut ? "default" : "outline"}
        aria-label={soldOut ? `Put ${name} back in stock` : `Mark ${name} sold out`}
        // Two short lines on a phone, so the dish's name keeps its room.
        className={compact ? "max-sm:h-11 max-sm:w-[4.75rem] max-sm:px-1 max-sm:text-xs max-sm:leading-tight max-sm:whitespace-normal" : undefined}
      >
        {soldOut ? "Back in stock" : "Mark sold out"}
      </SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
