"use client";
/**
 * "Visible to" for one of my open slots (M2-B2). All Partners is the default (also partners added
 * later). With one partner the other choice is Only Me; with several it is Choose, which shows a
 * box to tick for each partner (none ticked = only me). Hidden when I have no partners.
 */
import { Choice } from "@/components/ui/dialog";
import { visibilityChoice, type VisibleTo } from "@/lib/calendar/visibility";
import type { Person } from "@/lib/calendar/types";

export function VisibleToField({ partners, value, onChange }: {
  partners: Person[];
  value: VisibleTo;
  onChange: (v: VisibleTo) => void;
}) {
  if (partners.length === 0) return null;
  const several = partners.length > 1;
  const ticked = value ?? [];

  return (
    <div className="flex flex-col gap-2">
      <Choice
        label="Visible to"
        value={value === null ? "all" : "some"}
        options={[
          { value: "all", label: "All Partners" },
          { value: "some", label: several ? "Choose" : "Only Me" },
        ]}
        onChange={(v) => onChange(v === "all" ? null : [])}
      />
      {several && value !== null && (
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="sr-only">Partners who see it</legend>
          {partners.map((p) => (
            <label key={p.id} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={ticked.includes(p.id)}
                onChange={(e) =>
                  onChange(visibilityChoice(false, e.target.checked ? [...ticked, p.id] : ticked.filter((id) => id !== p.id)))
                }
              />
              {p.fullName || p.name}
            </label>
          ))}
        </fieldset>
      )}
      {value !== null && ticked.length === 0 && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">Only you see this slot. No partner can book it with you.</p>
      )}
    </div>
  );
}
