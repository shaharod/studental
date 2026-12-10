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

export function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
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
