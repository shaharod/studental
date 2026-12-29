"use client";
/**
 * "Visible To" for one of my open slots (M2-B2, user's design 2026-12-14):
 *   ( ) All Partners   the default; also partners added later
 *   ( ) From List ›    the arrow opens and closes a plain list right below (no frame; scrolls
 *                      when long): › closed, pointing down open. A box per partner: tick to add,
 *                      untick to remove. Choosing From List opens it; the arrow also chooses it.
 *                      Under it, in small letters, who sees the slot ("Visible to: Lexie Hunt,
 *                      Owen Hunt"), shown with the list open or closed.
 * Nobody ticked = only me. Hidden when I have no partners.
 */
import { useT } from "@/lib/i18n/client";
import { useId, useState } from "react";
import { visibilityChoice, type VisibleTo } from "@/lib/calendar/visibility";
import type { Person } from "@/lib/calendar/types";

export function VisibleToField({ partners, value, onChange }: {
  partners: Person[];
  value: VisibleTo;
  onChange: (v: VisibleTo) => void;
}) {
  const T = useT().calendar;
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();
  if (partners.length === 0) return null;
  const ticked = value ?? [];
  const chosen = partners.filter((p) => ticked.includes(p.id)).map((p) => p.fullName || p.name);
  const radio = "h-4 w-4 accent-accent";

  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1.5 text-footnote font-medium text-ink-2">{T.visibleToLabel}</legend>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          className={radio}
          checked={value === null}
          onChange={() => {
            onChange(null);
            setListOpen(false);
          }}
        />
        {T.allPartners}
      </label>
      <div className="flex items-center gap-1">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            className={radio}
            checked={value !== null}
            onChange={() => {
              onChange([]);
              setListOpen(true);
            }}
          />
          {T.fromList}
        </label>
        <button
          type="button"
          aria-expanded={listOpen && value !== null}
          aria-controls={listId}
          aria-label={listOpen && value !== null ? T.closeList : T.openList}
          title={listOpen && value !== null ? T.closeList : T.openList}
          onClick={() => {
            if (value === null) {
              onChange([]);
              return setListOpen(true);
            }
            setListOpen((o) => !o);
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full text-accent hover:bg-fill/60"
        >
          {/* Outer span mirrors in right-to-left (points left when closed); the inner one turns down when open. */}
          <span aria-hidden className="sd-flip-rtl flex">
            <span className={`text-xl leading-none transition-transform ${listOpen && value !== null ? "rotate-90" : ""}`}>›</span>
          </span>
        </button>
      </div>
      {value !== null && (
        <div className="flex flex-col gap-1 ps-6">
          {listOpen && (
            <ul id={listId} aria-label={T.partnersWhoSee} className="max-h-44 overflow-y-auto">
              {partners.map((p) => (
                <li key={p.id}>
                  <label className="flex items-center gap-2 py-1.5">
                    <input
                      type="checkbox"
                      className={radio}
                      checked={ticked.includes(p.id)}
                      onChange={(e) =>
                        onChange(
                          visibilityChoice(false, e.target.checked ? [...ticked, p.id] : ticked.filter((id) => id !== p.id)),
                        )
                      }
                    />
                    <span className="truncate">{p.fullName || p.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p aria-live="polite" className="mt-1 text-footnote text-ink-2">
            {chosen.length === 0
              ? T.onlyYouSlot
              : T.visibleTo(chosen.join(", "))}
          </p>
        </div>
      )}
    </fieldset>
  );
}
