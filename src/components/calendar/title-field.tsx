"use client";
/**
 * The appointment's title: the procedure ("Composite filling"). Shared with my partner,
 * so never a patient's name. Suggests procedures I've used before (a list that grows by itself),
 * after `first` (the chosen course's requirements, so the names match for review).
 */
import { useT } from "@/lib/i18n/client";
import { useEffect, useId, useState } from "react";
import { RequiredMark, RequiredMarkInside } from "@/components/ui/form";
import { listPastTitles } from "@/server/calendar/actions";

export function TitleField({
  value,
  maxLength,
  onChange,
  first = [],
  labelInside = false,
  note = true,
}: {
  value: string;
  maxLength: number;
  onChange: (v: string) => void;
  /** Suggested before the rest (e.g. the chosen course's procedures). */
  first?: string[];
  /** "Procedure" as faded text inside the box (gone once typing) instead of a label above. */
  labelInside?: boolean;
  /** The "Your partner sees this…" line under the box (New Appointment leaves it out). */
  note?: boolean;
}) {
  const listId = useId();
  const T = useT().calendar;
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    listPastTitles().then((r) => r.ok && setSuggestions(r.data), () => {}); // offline: no suggestions
  }, []);

  return (
    <label className="flex flex-col gap-1 text-sm">
      {!labelInside && (
        <span className="text-footnote font-medium text-ink-2">
          {T.procedure}
          <RequiredMark />
        </span>
      )}
      <span className="relative flex flex-col">
        <input
          aria-label={labelInside ? T.procedure : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          list={listId}
          maxLength={maxLength}
          required
          autoComplete="off"
          placeholder={labelInside ? T.procedure : T.procedurePlaceholder}
          className={`sd-input text-base ${labelInside ? "!pe-7" : ""}`}
        />
        {labelInside && <RequiredMarkInside />}
      </span>
      <datalist id={listId}>
        {[...new Set([...first, ...suggestions])].map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      {note && (
        <span className="text-footnote text-ink-2">
          {T.partnerSees}
        </span>
      )}
    </label>
  );
}
