"use client";
/**
 * Small form building blocks used by the login, sign-up and login-code pages.
 * "use client" = this code runs in the browser (it needs to show a busy state).
 */
import { useFormStatus } from "react-dom";
import { REQUIRED_MISSING } from "@/lib/form-messages";
import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";

// suppressHydrationWarning on forms and fields: Chrome on iPhone adds its own autofill attributes
// (__gcruniqueid) to them before the app starts, which React would report as a mismatch.
// It only ignores attribute differences on that one element, not its contents.

export { REQUIRED_MISSING };

/**
 * A form's own check, instead of the browser's bubble on one field: a blocked save shows ONE red
 * sentence at the bottom (FormError): REQUIRED_MISSING when a mandatory field is empty, otherwise
 * the browser's text for the first wrong field (e.g. an email without "@"). The first wrong field
 * gets the focus, and every wrong one a red frame (`data-tried`, globals.css).
 * Use: `const check = useFormCheck();` `<form {...check.props}>` `<FormError message={check.message ?? state?.error} />`.
 */
export function useFormCheck() {
  const [message, setMessage] = useState<string>();
  const [tried, setTried] = useState(false);
  return {
    message,
    props: {
      "data-tried": tried ? "" : undefined,
      onInvalidCapture: (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault(); // no browser bubble
        const fields = Array.from(e.currentTarget.elements) as HTMLInputElement[];
        const wrong = fields.filter((f) => f.willValidate && !f.validity.valid);
        if (e.target === wrong[0]) wrong[0].focus();
        setTried(true);
        setMessage(wrong.some((f) => f.validity.valueMissing) ? REQUIRED_MISSING : wrong[0]?.validationMessage);
      },
      onSubmitCapture: () => setMessage(undefined),
    },
  };
}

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
