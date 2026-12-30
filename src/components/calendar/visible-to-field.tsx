"use client";
/**
 * "Visible To" for one of my open slots (M2-B2; redesign 2: one row with an eye and a drop-down):
 *   All Partners       the default; also partners added later
 *   Only Me            no partner can book it with me
 *   Choose Partners…   a box per partner right under the row: tick to add, untick to remove
 * Under the group, in small letters, who sees the slot ("Visible to: Lexie Hunt, Owen Hunt").
 * Nobody ticked = only me. Hidden when I have no partners.
 */
import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { ROW_PRESS } from "@/components/ui/button";
import { FieldGroup, PickRow } from "@/components/ui/field-row";
import { Icon } from "@/components/ui/icons";
import { joinNames } from "@/lib/calendar/events";
import { visibilityChoice, type VisibleTo } from "@/lib/calendar/visibility";
import type { Person } from "@/lib/calendar/types";

type Who = "all" | "me" | "some";

export function VisibleToField({ partners, value, onChange }: {
  partners: Person[];
  value: VisibleTo;
  onChange: (v: VisibleTo) => void;
}) {
  const t = useT();
  const T = t.calendar;
  /** "Choose Partners…" was picked: the boxes show, also while none is ticked. */
  const [choosing, setChoosing] = useState(() => !!value?.length);
  if (partners.length === 0) return null;
  const ticked = value ?? [];
  const nameOf = (p: Person) => p.fullName || p.name;
  const chosen = partners.filter((p) => ticked.includes(p.id)).map(nameOf);
  const who: Who = value === null ? "all" : choosing ? "some" : "me";

  function pick(next: Who) {
    setChoosing(next === "some");
    onChange(next === "all" ? null : next === "me" ? [] : ticked);
  }

  return (
    <FieldGroup
      note={
        <span aria-live="polite">
          {value === null
            ? T.canBookWithYou(joinNames(partners.map((p) => p.name), t))
            : chosen.length === 0
              ? T.onlyYouSlot
              : T.visibleTo(chosen.join(", "))}
        </span>
      }
    >
      <PickRow
        icon="eye"
        label={T.visibleToLabel}
        value={who}
        options={[
          { value: "all", label: T.allPartners },
          { value: "me", label: T.onlyMeChoice },
          { value: "some", label: T.choosePartners },
        ]}
        onPick={pick}
      />
      {who === "some" && (
        <ul aria-label={T.partnersWhoSee} className="max-h-44 overflow-y-auto border-t-[0.5px] border-separator ps-11.5 pe-3">
          {partners.map((p) => {
            const on = ticked.includes(p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onChange(visibilityChoice(false, on ? ticked.filter((id) => id !== p.id) : [...ticked, p.id]))}
                  className={`${ROW_PRESS} -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 px-2 text-start text-body text-ink`}
                >
                  <span aria-hidden className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border-[1.5px] ${on ? "border-accent bg-accent text-on-accent" : "border-ink-3"}`}>
                    {on && <Icon name="check" size={14} weight={2.8} />}
                  </span>
                  <span className="sd-press-text sd-press-start min-w-0 flex-1 truncate">{nameOf(p)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </FieldGroup>
  );
}
