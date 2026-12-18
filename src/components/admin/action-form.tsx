"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from "react";

import { Button } from "@/components/ui/button";
import { IDLE, type ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;

const FormContext = createContext<{ state: ActionState; pending: boolean }>({
  state: IDLE,
  pending: false,
});

type ActionFormProps = Omit<ComponentProps<"form">, "action"> & {
  action: Action;
  /** Empty the fields after a success, for "add new" forms. */
  resetOnSuccess?: boolean;
};

/** A form bound to a server action, with pending, success and error states. */
export function ActionForm({
  action,
  resetOnSuccess = false,
  className,
  children,
  ...props
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state.status === "success") ref.current?.reset();
  }, [state, resetOnSuccess]);

  // Next.js keeps a page you leave, hidden, with whatever was typed in it. Drop
  // unsaved typing, so it is never mistaken for saved data on the way back.
  useLayoutEffect(() => {
    const form = ref.current;
    return () => form?.reset();
  }, []);

  return (
    <FormContext.Provider value={{ state, pending }}>
      <form
        ref={ref}
        // Works before the page's scripts load. Always a POST, never a URL.
        action={formAction}
        onSubmit={(event) => {
          // Sending it ourselves stops React clearing what was typed on an error.
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const data = new FormData(event.currentTarget, submitter);
          startTransition(() => formAction(data));
        }}
        className={className}
        {...props}
      >
        {children}
      </form>
    </FormContext.Provider>
  );
}

export function SubmitButton({
  children,
  pendingText = "Saving…",
  ...props
}: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useContext(FormContext);
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? pendingText : children}
    </Button>
  );
}

export function FormMessage({ className }: { className?: string }) {
  const { state, pending } = useContext(FormContext);
  const message = pending ? "" : (state.message ?? "");
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={cn(
        "text-sm font-semibold empty:hidden",
        state.status === "error" ? "text-destructive" : "text-foreground",
        className,
      )}
    >
      {message}
    </p>
  );
}

export function FieldError({ name }: { name: string }) {
  const { state } = useContext(FormContext);
  const errors = state.fieldErrors?.[name];
  if (!errors?.length) return null;
  return <p className="text-sm font-semibold text-destructive">{errors.join(" ")}</p>;
}
