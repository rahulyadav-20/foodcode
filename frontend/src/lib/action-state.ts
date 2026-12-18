import type { z } from "zod";

export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Changes on every result, so the same message twice is still noticed. */
  at?: number;
};

export const IDLE: ActionState = { status: "idle" };

export const ok = (message: string): ActionState => ({
  status: "success",
  message,
  at: Date.now(),
});

export const fail = (message: string): ActionState => ({
  status: "error",
  message,
  at: Date.now(),
});

export const denied = () => fail("You do not have permission to do this.");

export function invalid(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    (fieldErrors[field] ??= []).push(issue.message);
  }
  return { status: "error", message: "Please check the marked fields.", fieldErrors, at: Date.now() };
}

/** Turns a database error into a message a person can act on. */
export function dbError(error: { code?: string; message: string }, subject: string): ActionState {
  if (error.code === "23505") return fail(`Another ${subject} already has this name.`);
  if (error.code === "23503") return fail(`This ${subject} is still used elsewhere.`);
  if (error.code === "42501") return denied();
  console.error(`Database error while saving ${subject}:`, error.code, error.message);
  return fail(`The ${subject} could not be saved. Try again.`);
}
