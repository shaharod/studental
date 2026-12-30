"use client";
/**
 * The appointment's title: the procedure ("Composite filling"). Shared with my partner,
 * so never a patient's name. Suggests procedures I've used before (a list that grows by itself),
 * after `first` (the chosen course's requirements, so the names match for review).
 */
import { useT } from "@/lib/i18n/client";
import { useEffect, useId, useState } from "react";
import { FieldGroup, FieldRow } from "@/components/ui/field-row";
import { Icon } from "@/components/ui/icons";
import { RequiredMark, RequiredMarkInside } from "@/components/ui/form";
import { listPastTitles } from "@/server/calendar/actions";

/** Procedures to choose from while typing: `first`, then the ones I've used before. */
function Suggestions({ id, first }: { id: string; first: string[] }) {
  const [past, setPast] = useState<string[]>([]);
  useEffect(() => {
    listPastTitles().then((r) => r.ok && setPast(r.data), () => {}); // offline: no suggestions
  }, []);
  return (
    <datalist id={id}>
      {[...new Set([...first, ...past])].map((s) => (
        <option key={s} value={s} />
      ))}
    </datalist>
  );
}

/** The same field as a row of a window (redesign 2): a tooth, then the text box; who sees it, under the group. */
export function TitleRow({ value, maxLength, onChange, first = [] }: { value: string; maxLength: number; onChange: (v: string) => void; first?: string[] }) {
  const listId = useId();
  const T = useT().calendar;
  return (
    <FieldGroup
      note={
        <span className="flex items-start gap-1.5">
          <Icon name="lock" size={14} className="mt-0.5 shrink-0" />
          <span>{T.partnerSeesOnly}</span>
        </span>
      }
    >
      <FieldRow icon="tooth" label={T.procedure}>
        <input
          aria-label={T.procedure}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          list={listId}
          maxLength={maxLength}
          required
          autoComplete="off"
          placeholder={T.procedure}
          className="sd-plain-input rounded-md"
        />
        <RequiredMark />
        <Suggestions id={listId} first={first} />
      </FieldRow>
    </FieldGroup>
  );
}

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
      <Suggestions id={listId} first={first} />
      {note && (
        <span className="text-footnote text-ink-2">
          {T.partnerSees}
        </span>
      )}
    </label>
  );
}
