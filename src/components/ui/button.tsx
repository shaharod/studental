/**
 * Buttons (design pass, 2026-12-29).
 *
 * New looks (capsule shape, Apple style):
 * - "filled": blue, the main action of a screen or dialog (Save, Book…)
 * - "tinted": light blue with blue text, second actions ("Open Slots", "+ Log")
 * - "plain": blue text only, small ones ("See All")
 * - "destructive": red text, for words with lasting effects ("Log Out of All Devices")
 * Old looks, kept until each screen is redone in the design pass: "primary" (black), "secondary"
 * (grey frame), "danger" (red frame).
 *
 * IconButton: a round button with only an icon (the word goes in `label`: read out and shown as a tooltip).
 * BackButton: the round ‹ at the top left of an inner page.
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ChevronLeftIcon } from "./icons";

export type ButtonVariant = "filled" | "tinted" | "plain" | "destructive" | "primary" | "secondary" | "danger";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** "small": as wide as its text, smaller letters (e.g. Account Settings screens). */
  size?: "normal" | "small";
};

const VARIANT: Record<ButtonVariant, string> = {
  filled: "rounded-full bg-accent text-on-accent",
  tinted: "rounded-full bg-accent-tint text-accent",
  plain: "rounded-full text-accent",
  destructive: "rounded-full text-danger",
  primary: "rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900",
  secondary: "rounded-lg border border-zinc-300 dark:border-zinc-700",
  danger: "rounded-lg border border-red-300 text-red-700 dark:border-red-800 dark:text-red-300",
};

const NEW_LOOK = new Set<ButtonVariant>(["filled", "tinted", "plain", "destructive"]);

/** The classes of a button, for a link that should look like one (`<Link className={buttonClass(…)}>`). */
export function buttonClass(variant: ButtonVariant = "secondary", size: "normal" | "small" = "normal") {
  if (!NEW_LOOK.has(variant)) {
    // Exactly the old classes, so screens not yet redone look the same.
    return `font-medium disabled:opacity-50 ${size === "small" ? "self-start px-3 py-1.5 text-sm" : "px-4 py-2"} ${VARIANT[variant]}`;
  }
  const sizing = size === "small" ? "self-start px-3.5 py-1.5 text-subhead" : "px-5 py-2.5 text-body";
  return `sd-press inline-flex items-center justify-center gap-1.5 font-medium disabled:opacity-50 ${sizing} ${VARIANT[variant]}`;
}

export function Button({ variant = "secondary", size = "normal", className = "", ...props }: ButtonProps) {
  // data-variant: Dialog marks itself "tried" when its main button is tapped (required fields turn red).
  const main = variant === "primary" || variant === "filled";
  return (
    <button
      type="button"
      data-variant={main ? "primary" : variant}
      {...props}
      className={`${buttonClass(variant, size)} ${className}`}
    />
  );
}

type IconTone = "neutral" | "tinted" | "filled" | "danger";

const ICON_TONE: Record<IconTone, string> = {
  neutral: "bg-surface text-ink shadow-float",
  tinted: "bg-accent-tint text-accent",
  filled: "bg-accent text-on-accent",
  danger: "bg-surface text-danger shadow-float",
};

/** Round icon button: 40 px on a phone, 36 px on a computer (still a 44 px tap target on phones via padding around it in rows). */
export function iconButtonClass(tone: IconTone = "neutral") {
  return `sd-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full lg:h-9 lg:w-9 disabled:opacity-50 ${ICON_TONE[tone]}`;
}

export function IconButton({
  label,
  tone = "neutral",
  className = "",
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  /** The action's word: read out by screen readers and shown as a tooltip. */
  label: string;
  tone?: IconTone;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} {...props} className={`${iconButtonClass(tone)} ${className}`}>
      {children}
    </button>
  );
}

/** The round ‹ back button. `label` names where it goes ("My Patients"); plain "Back" otherwise. */
export function BackButton({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className={iconButtonClass("neutral")}>
      <span className="sd-flip-rtl flex -translate-x-px rtl:translate-x-px">
        <ChevronLeftIcon size={20} />
      </span>
    </Link>
  );
}
