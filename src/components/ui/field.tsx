/**
 * Form fields in the new look (design pass, 2026-12-29): grey-filled boxes with corner 10 and a blue
 * ring while typing (`.sd-input`, globals.css). Used inside white cards and dialogs.
 * (ui/form.tsx `Field` keeps the old look until the login pages are redone.)
 */
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { RequiredMark } from "./form";

/** The label above a field, with the red * for required ones. */
function Label({ text, required, children }: { text: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-footnote font-medium text-ink-2">
        {text}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

export function TextField({ label, className = "", ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Label text={label} required={input.required}>
      <input {...input} suppressHydrationWarning className={`sd-input ${className}`} />
    </Label>
  );
}

export function SelectField({
  label,
  className = "",
  children,
  ...select
}: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Label text={label} required={select.required}>
      <select {...select} className={`sd-input ${className}`}>
        {children}
      </select>
    </Label>
  );
}

export function TextAreaField({ label, className = "", ...area }: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Label text={label} required={area.required}>
      <textarea {...area} className={`sd-input ${className}`} />
    </Label>
  );
}
