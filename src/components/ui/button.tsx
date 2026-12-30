/**
 * Buttons.
 * - "filled": the main color, the main action of a screen or dialog (Save, Book…)
 * - "tinted": light tint, second actions ("Open Slots", "+ Log")
 * - "plain": colored text only, small ones ("See All")
 * - "destructive": red text, for words with lasting effects ("Log Out of All Devices")
 *
 * IconButton: a round button with only an icon (the word goes in `label`: read out and shown as a tooltip).
 * BackButton: the round ‹ at the top of an inner page.
 *
 * Every one of them has the pressed look (`sd-press`, globals.css). A button that opens a menu or a
 * sheet sets aria-expanded, and then stays pressed for as long as it is open.
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon } from "./icons";

export type ButtonVariant = "filled" | "tinted" | "plain" | "destructive";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** "small": as wide as its text, smaller letters (e.g. Account Settings screens). */
  size?: "normal" | "small";
};

/** The colors while pressed (sd-press reads these two). */
const PRESS_MAIN = "[--sd-press-bg:var(--sd-accent-pressed)] [--sd-press-ink:var(--sd-on-accent)]";
/** The pressed look of a whole row (a menu item, a choice in a list): the light fill instead of a dark color. */
export const ROW_PRESS = "sd-press [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-ink)] active:rounded-xl aria-expanded:rounded-xl";
const VARIANT: Record<ButtonVariant, string> = {
  filled: `bg-accent text-on-accent ${PRESS_MAIN}`,
  tinted: "bg-accent-tint text-link",
  plain: "text-link [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-card-link)]",
  destructive: "text-danger [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-danger)]",
};

/** The classes of a button, for a link that should look like one (`<Link className={buttonClass(…)}>`). */
export function buttonClass(variant: ButtonVariant = "tinted", size: "normal" | "small" = "normal") {
  const sizing = size === "small" ? "self-start px-3.5 py-1.5 text-subhead" : "px-5 py-2.5 text-body";
  return `sd-press inline-flex items-center justify-center gap-1.5 rounded-full font-medium disabled:opacity-50 ${sizing} ${VARIANT[variant]}`;
}

export function Button({ variant = "tinted", size = "normal", className = "", children, ...props }: ButtonProps) {
  // data-variant: Dialog / Window mark themselves "tried" when their main button is tapped (required fields turn red).
  return (
    <button
      type="button"
      data-variant={variant === "filled" ? "primary" : variant}
      {...props}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      <span className="sd-press-text inline-flex items-center justify-center gap-1.5">{children}</span>
    </button>
  );
}

/** r2:screens-b. The large buttons under an opened Inbox message (Approve, Decline, Open the Same). */
export function bigButtonClass(tone: "filled" | "danger" | "grey") {
  const color = {
    filled: `bg-accent text-on-accent ${PRESS_MAIN}`,
    danger: "bg-danger-tint text-danger [--sd-press-bg:var(--sd-danger)]",
    grey: "bg-fill text-ink",
  }[tone];
  return `sd-press flex min-h-13 items-center justify-center gap-2 rounded-[0.875rem] px-4 py-2 text-center text-headline disabled:opacity-50 ${color}`;
}

/** r2:screens-b. A white 64 px tile, icon above its word (the patient page's Call | Booking Link | More). */
export const TILE_BUTTON =
  "sd-press flex h-16 min-w-0 flex-col items-center justify-center gap-1.25 rounded-[0.875rem] bg-surface text-caption font-medium text-link shadow-card disabled:opacity-50";

type IconTone = "neutral" | "soft" | "tinted" | "filled" | "danger" | "dangerSoft";

const ICON_TONE: Record<IconTone, string> = {
  /** White with a small shadow: on the page (back, Inbox). */
  neutral: "bg-surface text-ink shadow-float",
  /** The light fill: filter, ⋯, + next to a search box or in the calendar's top row, × in windows. */
  soft: "bg-fill text-ink",
  tinted: "bg-accent-tint text-link",
  filled: `bg-accent text-on-accent ${PRESS_MAIN}`,
  danger: "bg-surface text-danger shadow-float [--sd-press-bg:var(--sd-danger)]",
  dangerSoft: "bg-danger-tint text-danger [--sd-press-bg:var(--sd-danger)]",
};

type IconSize = "small" | "normal" | "large";
const ICON_SIZE: Record<IconSize, string> = {
  // The tap area reaches 6 px past the circle (44 px in all).
  small: "h-8 w-8 before:absolute before:-inset-1.5 before:rounded-full before:content-['']",
  normal: "h-10 w-10 lg:h-9 lg:w-9",
  large: "h-11 w-11 lg:h-9 lg:w-9",
};

/** Round icon button: 40 px on a phone, 36 px on a computer; "large" (top row of a page) = 44 px on a phone;
 *  "small" = 32 px everywhere (next to a piece of text, like the pencils on the patient page). */
export function iconButtonClass(tone: IconTone = "neutral", size: IconSize = "normal") {
  return `sd-press relative inline-flex ${ICON_SIZE[size]} shrink-0 items-center justify-center rounded-full disabled:opacity-50 ${ICON_TONE[tone]}`;
}

export function IconButton({
  label,
  tone = "neutral",
  size = "normal",
  className = "",
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  /** The action's word: read out by screen readers and shown as a tooltip. */
  label: string;
  tone?: IconTone;
  size?: IconSize;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} {...props} className={`${iconButtonClass(tone, size)} ${className}`}>
      {children}
    </button>
  );
}

/** The round ‹ back button. `label` (already in the page's language) names where it goes, or just "Back". */
export function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className={iconButtonClass("neutral", "large")}>
      <span className="flex -translate-x-px rtl:translate-x-px">
        <Icon name="back" weight={2.2} />
      </span>
    </Link>
  );
}
