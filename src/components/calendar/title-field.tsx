"use client";
/**
 * The appointment's title: the procedure ("Composite filling"). Shared with my partner,
 * so never a patient's name. Suggests procedures I've used before (a list that grows by itself),
 * after `first` (the chosen course's requirements, so the names match for review).
 */
import { useEffect, useId, useState } from "react";
import { listPastTitles } from "@/server/calendar/actions";

export function TitleField({
  value,
  maxLength,
  onChange,
  first = [],
}: {
  value: string;
  maxLength: number;
  onChange: (v: string) => void;
  /** Suggested before the rest (e.g. the chosen course's procedures). */
  first?: string[];
}) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    listPastTitles().then((r) => r.ok && setSuggestions(r.data));
  }, []);

  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">Procedure</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        maxLength={maxLength}
        required
        autoComplete="off"
        placeholder="e.g. Composite filling"
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
      />
      <datalist id={listId}>
        {[...new Set([...first, ...suggestions])].map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">
        Your partner sees this. The procedure only, never the patient&apos;s name.
      </span>
    </label>
  );
}
