"use client";
/**
 * Small form building blocks used by the login, sign-up and 2FA pages.
 * "use client" = this code runs in the browser (it needs to show a busy state).
 */
import { useFormStatus } from "react-dom";
import type { InputHTMLAttributes, ReactNode } from "react";

// suppressHydrationWarning on forms and fields: Chrome on iPhone adds its own autofill attributes
// (__gcruniqueid) to them before the app starts, which React would report as a mismatch.
// It only ignores attribute differences on that one element, not its contents.

/** Shown when a save is blocked because a mandatory field (red "*", now framed red) is empty. */
export const REQUIRED_MISSING = "Please fill in all required fields.";

/**
 * The red "*" after a mandatory field's label (hidden from screen readers: the field itself says
 * it is required). A required field left empty gets a red frame once the user tries to save
 * (globals.css: `.sd-tried`, set by Dialog, or the browser's own check on a form).
 */
export function RequiredMark() {
  // The "*" is drawn by CSS (.sd-required), so it isn't part of the field's name ("From", not "From *").
  return <span aria-hidden className="sd-required ms-0.5 text-red-600 dark:text-red-400" />;
}

/** The red "*" at the right end inside a box whose label is the faded text inside it. */
export function RequiredMarkInside() {
  return (
    <span
      aria-hidden
      className="sd-required pointer-events-none absolute inset-y-0 end-3 flex items-center text-red-600 dark:text-red-400"
    />
  );
}

export function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">
        {label}
        {input.required && <RequiredMark />}
      </span>
      <input
        {...input}
        suppressHydrationWarning
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-300"
      />
    </label>
  );
}

/** Submit button that disables itself while the server is working. */
export function SubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
    >
      {pending ? "…" : children}
    </button>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
      {message}
    </p>
  );
}
