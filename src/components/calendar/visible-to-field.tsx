"use client";
/**
 * "Visible To" for one of my open slots (M2-B2, user's design 2026-12-14):
 *   ( ) All Partners   the default; also partners added later
 *   ( ) From List      right below it, a list (scrolls when long) with a box per partner: tick to
 *                      add, untick to remove. Under the list, in small letters, who sees the slot,
 *                      in full ("Visible to: Lexie Hunt, Owen Hunt").
 * Nobody ticked = only me. Hidden when I have no partners.
 */
import { visibilityChoice, type VisibleTo } from "@/lib/calendar/visibility";
import type { Person } from "@/lib/calendar/types";

export function VisibleToField({ partners, value, onChange }: {
  partners: Person[];
  value: VisibleTo;
  onChange: (v: VisibleTo) => void;
}) {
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
          }}
        />
        All Partners
      </label>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          className={radio}
          checked={value !== null}
          onChange={() => {
            onChange([]);
          }}
        />
        From List
      </label>
      {value !== null && (
        <div className="flex flex-col gap-1 ps-6">
          <ul
            aria-label="Partners who see it"
            className="max-h-44 overflow-y-auto rounded-lg border border-zinc-300 bg-white py-1 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {partners.map((p) => (
              <li key={p.id}>
                <label className="flex items-center gap-2 px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800">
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
          <p aria-live="polite" className="text-xs text-zinc-600 dark:text-zinc-400">
            {chosen.length === 0
              ? "Only you see this slot. No partner can book it with you."
              : `Visible to: ${chosen.join(", ")}`}
          </p>
        </div>
      )}
    </fieldset>
  );
}
