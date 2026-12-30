"use client";
/**
 * The redesign's window (New Appointment, Open Slots, Edit Requirement…): × | title | ✓, with a red trash
 * can next to the ✓ when something existing is edited. A sheet from the bottom on phones, a centred window
 * on computers. The window has the page's color; the fields sit on it in white groups (ui/field-row.tsx).
 *
 * - Tapping the dark background, × or Escape closes it.
 * - `done` = the ✓. With `form` it submits the <form> of that id, otherwise it calls onClick.
 * - Once ✓ was tapped, every required field still empty gets a red frame (`sd-tried`, globals.css).
 * - `icons`: more icon buttons next to the ✓ (e.g. the appointment's pencil).
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { IconButton } from "./button";
import { FitLine } from "./fit-line";
import { Icon } from "./icons";

export function Window({
  title,
  onClose,
  done,
  remove,
  icons,
  titleHidden = false,
  children,
}: {
  title: string;
  /** r2:calendar: the title is only the window's name for screen readers (the content shows it in big letters). */
  titleHidden?: boolean;
  onClose: () => void;
  /** The ✓ button. `label`: what it does ("Save", "Book"). */
  done?: { label: string; onClick?: () => void; form?: string; disabled?: boolean };
  /** The red trash can. */
  remove?: { label: string; onClick: () => void; disabled?: boolean };
  icons?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sd-window-back fixed inset-0 z-50 flex items-end justify-center bg-black/32 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        onInvalidCapture={() => setTried(true)}
        className={`${tried ? "sd-tried " : ""}sd-window flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-card shadow-menu sm:max-w-120 sm:rounded-[1.125rem]`}
      >
        {/* The grabber bar of an iPhone sheet (phones only; looks only, the sheet doesn't drag). */}
        <div aria-hidden className="mx-auto mt-1.5 h-[5px] w-9 shrink-0 rounded-full bg-ink-3 opacity-40 sm:hidden" />
        <div className="flex h-14 shrink-0 items-center gap-2 px-3">
          {/* Both sides take the same room, so the title stays in the middle. */}
          <div className="flex flex-1">
            <IconButton label={t.common.close} tone="soft" onClick={onClose}>
              <Icon name="close" size={18} weight={2.2} />
            </IconButton>
          </div>
          {titleHidden ? (
            <h2 id={titleId} className="sr-only">{title}</h2>
          ) : (
            <FitLine as="h2" id={titleId} className="text-center text-headline text-ink">{title}</FitLine>
          )}
          <div className="flex flex-1 justify-end gap-2">
            {icons}
            {remove && (
              <IconButton label={remove.label} tone="dangerSoft" onClick={remove.onClick} disabled={remove.disabled}>
                <Icon name="trash" size={18} weight={2.2} />
              </IconButton>
            )}
            {done && (
              <IconButton
                label={done.label}
                tone="filled"
                type={done.form ? "submit" : "button"}
                form={done.form}
                disabled={done.disabled}
                onClick={() => {
                  setTried(true);
                  done.onClick?.();
                }}
              >
                <Icon name="check" size={18} weight={2.2} />
              </IconButton>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-5.5 overflow-y-auto px-4 pt-1.5 sd-safe-bottom">{children}</div>
      </div>
    </div>
  );
}
