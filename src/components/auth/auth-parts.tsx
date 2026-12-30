"use client";
/**
 * Building blocks for the logged-out pages (login, sign-up, code, forgot / new password; redesign 2):
 * a white card with an optional title and explanation, fields as rows that start with an icon, the
 * full-width main button, and the small centered line with a link under a card ("No account yet? Sign up").
 * On computers the page itself is one white card (the layout), so the card here has no box of its own.
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Card } from "@/components/ui/card";
import { FitLine } from "@/components/ui/fit-line";
import { Icon, type IconName } from "@/components/ui/icons";

export function AuthCard({ title, text, children }: { title?: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3.5 p-4 lg:overflow-visible lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
      {title && (
        <div className="flex flex-col gap-1.5">
          <FitLine as="h2" className="text-section text-ink">{title}</FitLine>
          {text && <div className="text-subhead text-ink-2">{text}</div>}
        </div>
      )}
      {children}
    </Card>
  );
}

const LOOK = {
  main: "bg-accent text-on-accent [--sd-press-bg:var(--sd-accent-pressed)] [--sd-press-ink:var(--sd-on-accent)]",
  second: "bg-fill text-ink lg:bg-accent-tint lg:text-link",
};

/** A full-width button of these pages. "second": next to a main one (Log in, under Log In with Passkey). */
export function AuthButton({ look = "main", className = "", ...props }: { look?: keyof typeof LOOK } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`sd-press flex h-12.5 w-full items-center justify-center gap-2.5 rounded-xl text-body font-semibold disabled:opacity-50 ${LOOK[look]} ${className}`}
    />
  );
}

/** The form's main button; disables itself while the server is working. */
export function AuthSubmit({ look, children }: { look?: keyof typeof LOOK; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <AuthButton type="submit" look={look} disabled={pending}>
      {pending ? "…" : children}
    </AuthButton>
  );
}

/** The form's text boxes, as rows of one group. */
export function AuthFields({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-xl bg-surface-2">{children}</div>;
}

/** One row: an icon and a text box whose name is the faded text inside it (and read out by screen readers). */
export function AuthField({ icon, label, ...input }: { icon: IconName; label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="sd-auth-field flex h-11.5 items-center gap-3 border-separator px-3.5 lg:h-12.5 [&+&]:border-t-[0.5px]">
      <Icon name={icon} size={18} className="shrink-0 text-ink-2" />
      <span className="sr-only">{label}</span>
      <input {...input} placeholder={label} suppressHydrationWarning className="sd-plain-input h-full" />
    </label>
  );
}

/** A centered line under a card: an optional question, then a link. */
export function AuthLink({ before, href, className = "", children }: { before?: string; href: string; className?: string; children: ReactNode }) {
  return (
    <p className={`text-center text-subhead text-ink-2 ${className}`}>
      {before && <>{before} </>}
      <Link href={href} className={`inline-block py-1 text-link ${before ? "font-semibold" : ""}`}>{children}</Link>
    </p>
  );
}

/** A short message above the form ("You were logged out…"). */
export function AuthNotice({ children }: { children: ReactNode }) {
  return <p className="rounded-card bg-surface px-4 py-3 text-subhead text-ink shadow-card lg:bg-accent-tint lg:shadow-none">{children}</p>;
}
