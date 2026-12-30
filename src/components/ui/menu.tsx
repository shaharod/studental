"use client";
/**
 * A drop-down menu or panel under an icon button (filter, ⋯, +). The button stays pressed while it is open.
 * - MenuButton: the button and its panel. Closes on a tap outside (which does nothing else: a clear layer over
 *   the page catches it), on Escape, and when an item is chosen (call the `close` given to `children`). kind "menu" = a list of actions; "panel" = anything else (choices).
 * - MenuItem: one action: icon, word, optional second line.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconButton, ROW_PRESS, TILE_BUTTON } from "./button";
import { Icon, type IconName } from "./icons";
import { useEscapeToClose } from "./open-list";

/**
 * The clear layer behind an open menu: a tap outside only closes the menu.
 * - It closes on the click, not on the press: gone any earlier, the click would land on the page behind.
 * - Screen-wide by its width, not by both edges: inside the computer's glass sidebar "fixed" is measured
 *   from the sidebar.
 * - A bar with its own z-index has to rise while its menu is open (find it by `data-menu-layer`).
 */
export function MenuLayer({ onClose }: { onClose: () => void }) {
  return <div aria-hidden data-menu-layer className="fixed inset-y-0 start-0 z-40 w-screen" onClick={onClose} />;
}

export function MenuButton({
  label,
  icon,
  text,
  tile = false,
  kind = "menu",
  iconWeight,
  width = "w-70",
  align = "end",
  disabled,
  children,
}: {
  label: string;
  icon: IconName;
  /** A short text next to the icon (the button is then wider, on the page: white). */
  text?: string;
  /** r2:screens-b. A white tile with the word under the icon (the patient page), sharing its row's width. */
  tile?: boolean;
  kind?: "menu" | "panel";
  iconWeight?: number;
  /** The panel's width (a Tailwind class). */
  width?: string;
  /** Which edge of the button the panel lines up with ("end": for buttons at the end of a row). */
  align?: "start" | "end";
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  // For the parts of the page that lie above the clear layer (below).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  useEscapeToClose(open, close);

  return (
    <div ref={box} className={`relative flex ${tile ? "min-w-0 flex-1" : "shrink-0"}`}>
      {tile ? (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className={`${TILE_BUTTON} flex-1`}
        >
          <Icon name={icon} size={20} weight={iconWeight} />
          <span className="sd-press-text">{label}</span>
        </button>
      ) : text !== undefined ? (
        <button
          type="button"
          aria-label={label}
          title={label}
          aria-haspopup={kind === "menu" ? "menu" : "dialog"}
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className="sd-press flex h-10 items-center gap-1.5 rounded-full bg-surface ps-2.75 pe-3.5 text-subhead font-semibold text-ink shadow-float disabled:opacity-50"
        >
          <Icon name={icon} size={19} weight={iconWeight} />
          <span className="sd-press-text">{text}</span>
        </button>
      ) : (
      <IconButton
        label={label}
        tone="soft"
        aria-haspopup={kind === "menu" ? "menu" : "dialog"}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name={icon} weight={iconWeight} />
      </IconButton>
      )}
      {open && <MenuLayer onClose={close} />}
      {open && (
        <div
          role={kind === "menu" ? "menu" : "dialog"}
          aria-label={label}
          className={`absolute ${align === "end" ? "end-0" : "start-0"} top-full z-40 mt-2 max-h-[70dvh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[14px] bg-surface shadow-menu ${width}`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  label,
  detail,
  danger = false,
  round = false,
  value,
  expanded,
  iconAtEnd = false,
  checked,
  disabled,
  title,
  "aria-label": ariaLabel,
  href,
  onClick,
}: {
  icon?: IconName;
  label: string;
  detail?: string;
  danger?: boolean;
  /** The icon in a tinted circle, for menus with a second line per item (the calendar's +). */
  round?: boolean;
  /** Shown at the end, grey ("English"). */
  value?: string;
  /** For an item that opens more choices under itself. */
  expanded?: boolean;
  /** r2:screens-b. The icon after the word (the patient page's More). */
  iconAtEnd?: boolean;
  /** r2:screens-b. One choice of several (My Patients' filter): a check mark at the start of the chosen one. */
  checked?: boolean;
  /** r2:screens-b. These three come from useNeedsInternet's guard(). */
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
  href?: string;
  onClick?: () => void;
}) {
  const cls = `${ROW_PRESS} group flex w-full items-center gap-3 border-separator px-3.5 text-start text-subhead disabled:opacity-50 not-aria-expanded:hover:bg-fill/60 [&+&]:border-t-[0.5px] ${detail ? "min-h-15 py-2.5" : "min-h-11"} ${danger ? "text-danger [--sd-press-ink:var(--sd-danger)]!" : "text-ink"}`;
  const body = (
    <>
      {checked !== undefined && <span className="flex w-4.5 shrink-0 text-link">{checked && <Icon name="check" size={18} weight={2.2} />}</span>}
      {icon && !iconAtEnd &&
        (round ? (
          <span className={`flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full ${danger ? "bg-danger-tint text-danger" : "bg-accent-tint text-link"}`}>
            <Icon name={icon} size={18} weight={1.9} />
          </span>
        ) : (
          <Icon name={icon} size={19} />
        ))}
      <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col">
        <span className={detail ? "font-semibold" : ""}>{label}</span>
        {detail && <span className="text-footnote text-ink-2 group-aria-expanded:text-on-accent">{detail}</span>}
      </span>
      {icon && iconAtEnd && <Icon name={icon} size={19} />}
      {value && <span className="sd-press-text shrink-0 text-sm text-ink-2 group-aria-expanded:text-on-accent">{value}</span>}
    </>
  );
  if (href) return <Link role="menuitem" href={href} onClick={onClick} className={cls}>{body}</Link>;
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      aria-expanded={expanded}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cls}
    >
      {body}
    </button>
  );
}
