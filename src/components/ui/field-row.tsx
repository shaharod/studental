"use client";
/**
 * The fields of a window (ui/window.tsx): white groups of rows; each row starts with an icon instead of a
 * written label (the word is still there for screen readers and as a tooltip).
 * - FieldGroup: one white group, with an optional small grey title above and a note under it.
 * - FieldRow: icon + anything (a text box with `sd-plain-input`, a date, a switch…).
 * - PickRow: a drop-down: the row shows the choice; tapping it opens the list right under the row.
 */
import { useId, useState, type ReactNode } from "react";
import { ROW_PRESS } from "./button";
import { Icon, type IconName } from "./icons";
import { scrollToOpened, useEscapeToClose } from "./open-list";

export function FieldGroup({ title, note, children }: { title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {title && <span className="px-3.5 text-footnote font-semibold tracking-wide text-ink-2 uppercase">{title}</span>}
      <div className="sd-field-group overflow-hidden rounded-xl bg-surface">{children}</div>
      {note && <div className="px-3.5 pt-0.5 text-footnote text-ink-2">{note}</div>}
    </div>
  );
}

export function FieldRow({ icon, label, children }: { icon?: IconName; label?: string; children: ReactNode }) {
  return (
    <div className="sd-field-row ps-3.5">
      <div className="sd-field-line flex min-h-12 items-center gap-3 pe-3">
        {icon && (
          <span title={label} className="flex shrink-0 text-link">
            <Icon name={icon} />
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

export type PickOption<T extends string> = { value: T; label: string; detail?: string };

export function PickRow<T extends string>({
  icon,
  label,
  value,
  options,
  onPick,
  placeholder,
  missing = false,
  disabled = false,
  children,
}: {
  icon?: IconName;
  /** What is chosen here ("Course"): the button's name. */
  label: string;
  value: T | null;
  options: readonly PickOption<T>[];
  onPick: (value: T) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** r2:calendar: a required choice not made yet: a red frame once ✓ was tapped (like an empty required box). */
  missing?: boolean;
  disabled?: boolean;
  /** Under the options (e.g. "+ New Patient"). Gets a function that closes the list. */
  children?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  useEscapeToClose(open, () => setOpen(false));
  const chosen = options.find((o) => o.value === value);
  return (
    <>
      <FieldRow icon={icon} label={label}>
        <button
          type="button"
          aria-label={chosen ? `${label}: ${chosen.label}` : label}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          data-required-missing={missing || undefined}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className={`${ROW_PRESS} group -mx-2 my-1 flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 text-start text-body text-ink`}
        >
          <span className="sd-press-text sd-press-start flex min-w-0 flex-col">
            <span className={`truncate ${chosen ? "" : "text-ink-2 group-aria-expanded:text-on-accent"}`}>{chosen?.label ?? placeholder ?? label}</span>
            {chosen?.detail && <span className="truncate text-caption text-ink-2 group-aria-expanded:text-on-accent">{chosen.detail}</span>}
          </span>
          <Icon name="upDown" size={16} className="text-ink-3 group-aria-expanded:text-on-accent" />
        </button>
      </FieldRow>
      {open && (
        <div ref={scrollToOpened} className="scroll-mb-4 border-t-[0.5px] border-separator ps-11.5 pe-3">
          <div role="listbox" id={listId} aria-label={label}>
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                onClick={() => {
                  onPick(o.value);
                  setOpen(false);
                }}
                className={`${ROW_PRESS} -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 px-2 text-start text-body ${o.value === value ? "font-medium text-link" : "text-ink"}`}
              >
                <span className="sd-press-text sd-press-start min-w-0 flex-1 truncate">{o.label}</span>
                {o.detail && <span className="sd-press-text shrink-0 text-footnote text-ink-2">{o.detail}</span>}
                <span className="flex w-5 shrink-0 text-link">{o.value === value && <Icon name="check" size={18} weight={2.2} />}</span>
              </button>
            ))}
          </div>
          {children?.(() => setOpen(false))}
        </div>
      )}
    </>
  );
}
