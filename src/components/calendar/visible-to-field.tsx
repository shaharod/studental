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
import { useId, useState } from "react";
import { visibilityChoice, type VisibleTo } from "@/lib/calendar/visibility";
import type { Person } from "@/lib/calendar/types";

export function VisibleToField({ partners, value, onChange }: {
  partners: Person[];
  value: VisibleTo;
  onChange: (v: VisibleTo) => void;
}) {
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();
  if (partners.length === 0) return null;
  const ticked = value ?? [];
  const chosen = partners.filter((p) => ticked.includes(p.id)).map((p) => p.fullName || p.name);
  const radio = "h-4 w-4 accent-zinc-900 dark:accent-zinc-100";

  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-medium">Visible To</legend>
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
        All Partners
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
          From List
        </label>
        <button
          type="button"
          aria-expanded={listOpen && value !== null}
          aria-controls={listId}
          aria-label={listOpen && value !== null ? "Close the list" : "Open the list"}
          title={listOpen && value !== null ? "Close the list" : "Open the list"}
          onClick={() => {
            if (value === null) {
              onChange([]);
              return setListOpen(true);
            }
            setListOpen((o) => !o);
          }}
          className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <span
            aria-hidden
            className={`text-xl leading-none transition-transform ${listOpen && value !== null ? "rotate-90" : ""}`}
          >
            ›
          </span>
        </button>
      </div>
      {value !== null && (
        <div className="flex flex-col gap-1 ps-6">
          {listOpen && (
            <ul id={listId} aria-label="Partners who see it" className="max-h-44 overflow-y-auto">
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
          <p aria-live="polite" className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {chosen.length === 0
              ? "Only you see this slot. No partner can book it with you."
              : `Visible to: ${chosen.join(", ")}`}
          </p>
        </div>
      )}
    </fieldset>
  );
}
