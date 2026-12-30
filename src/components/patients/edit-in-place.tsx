"use client";
/**
 * Changing a patient's name or phone right where it stands on the patient's page (user, 2026-12-31): the pencil
 * turns the text into a field of the same look, and itself into ✓.
 *  - ✓, Enter or a tap outside saves; Escape puts the old text back. Unchanged text saves nothing.
 *  - A new phone that is IDENTICAL to another patient's (not just similar) is pointed out first: it may be the same
 *    person (user, 2026-12-13). Saving it anyway is allowed (family members can share a phone), but only with ✓ or
 *    Enter: a tap outside leaves the field open then.
 *  - Works offline (O2): saved on this device at once; with sync on it's sent when back online.
 */
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { patientRoute } from "@/lib/app-routes";
import type { LookAlikeSettings } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import type { LocalPatient } from "@/lib/patients/backup";
import { findSamePhone, phoneDigits } from "@/lib/patients/look-alike";
import type { LocalPatients } from "./use-local-patients";

export type EditField = "name" | "phone";
/** One edit, from the pencil until it is saved or cancelled. */
type Edit = { id: number; field: EditField; before: string; text: string };
/** Marks what belongs to the field being edited (the field, its ✓, the same-phone note): a tap there isn't "outside". */
const REGION = "data-editing";

export function useEditInPlace({
  patientId,
  code,
  local,
  lookAlike,
  onSaved,
}: {
  patientId: string;
  code: string;
  local: LocalPatients;
  /** Config patients.lookAlike (phone length). */
  lookAlike: LookAlikeSettings;
  onSaved: (message: string) => void;
}) {
  const t = useT();
  const P = t.patients;
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busyId, setBusyId] = useState(0);
  const lastId = useRef(0);
  /** The edit already being saved (leaving the field and the tap that caused it both ask). */
  const saving = useRef(0);
  const saved = local.byId.get(patientId);
  // Only a CHANGED phone is checked.
  const samePhone =
    edit?.field === "phone" && phoneDigits(edit.text) !== phoneDigits(edit.before) ? findSamePhone(edit.text, local.patients, patientId, lookAlike) : [];

  /** Closes this edit; the other field may have been opened since. */
  const close = (id: number) => setEdit((e) => (e?.id === id ? null : e));
  const commit = async (outside = false) => {
    if (!edit || saving.current === edit.id) return;
    if (edit.text.trim() === edit.before.trim()) return close(edit.id);
    if (outside && samePhone.length > 0) return;
    saving.current = edit.id;
    setBusyId(edit.id);
    const { queued } = await local.save({ patientId, code, name: saved?.name ?? "", phone: saved?.phone ?? "", [edit.field]: edit.text });
    close(edit.id);
    onSaved(local.locked ? P.edit.savedLocked(code) : queued ? t.offline.savedWillSend : local.syncOnHere ? P.edit.savedAll(code) : P.edit.savedHere(code));
  };

  // A tap outside saves (iPhones don't always take the cursor out of the field then). Scrolling isn't a tap.
  const leave = useRef(commit);
  useEffect(() => {
    leave.current = commit;
  });
  const editing = edit !== null;
  useEffect(() => {
    if (!editing) return;
    const onTap = (e: PointerEvent) => !(e.target as Element | null)?.closest?.(`[${REGION}]`) && void leave.current(true);
    document.addEventListener("pointerup", onTap);
    return () => document.removeEventListener("pointerup", onTap);
  }, [editing]);

  return {
    edit,
    busy: edit !== null && busyId === edit.id,
    samePhone,
    ready: local.ready,
    begin: (field: EditField) => {
      if (edit && saving.current !== edit.id) return; // the other field is still open: it asks about the same phone
      const before = saved?.[field] ?? "";
      setEdit({ id: ++lastId.current, field, before, text: before });
    },
    change: (text: string) => setEdit((e) => e && { ...e, text }),
    commit,
    cancel: () => {
      if (edit && saving.current !== edit.id) close(edit.id);
    },
  };
}

export type EditInPlace = ReturnType<typeof useEditInPlace>;

/** The pencil; while its field is open, the ✓ that saves (the same circle, in the main color). */
export function EditButton({ editor, field, className = "" }: { editor: EditInPlace; field: EditField; className?: string }) {
  const t = useT();
  const P = t.patients;
  if (editor.edit?.field === field) {
    return (
      <IconButton
        {...{ [REGION]: "" }}
        label={editor.samePhone.length > 0 ? P.edit.saveAnyway : t.common.save}
        tone="filled"
        size="small"
        disabled={editor.busy}
        onMouseDown={(e) => e.preventDefault()} // the cursor stays in the field until it is saved
        onClick={() => void editor.commit()}
      >
        <Icon name="check" size={16} weight={2.2} />
      </IconButton>
    );
  }
  return (
    <IconButton
      label={field === "name" ? P.page.editName : P.page.editPhone}
      tone="tinted"
      size="small"
      className={className}
      onClick={() => editor.begin(field)}
      // Works offline too (O2): the name is saved on this device; with sync on it's sent later.
      disabled={!editor.ready}
    >
      <Icon name="pencil" size={16} />
    </IconButton>
  );
}

/**
 * The text as a field: exactly as wide as what's in it (or its placeholder), so it stays where the text was, with a
 * thin line under it. The cursor starts at the end. `className`: the letters, the same as the text's.
 */
export function EditInput({
  editor,
  label,
  className = "",
  ...input
}: { editor: EditInPlace; label: string } & Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "placeholder" | "dir" | "className">) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const text = editor.edit?.text ?? "";
  return (
    <span {...{ [REGION]: "" }} className={`relative inline-block max-w-full min-w-6 overflow-hidden shadow-[0_1.5px_0_var(--sd-link)] ${className}`}>
      {/* The same letters, unseen: they give the field its width (and room for the cursor). */}
      <span aria-hidden className="invisible block pe-0.5 whitespace-pre">{text || input.placeholder || " "}</span>
      <input
        ref={ref}
        {...input}
        aria-label={label}
        value={text}
        readOnly={editor.busy}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => editor.change(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") void editor.commit();
          else if (e.key === "Escape") editor.cancel();
        }}
        onBlur={(e) => {
          // Not when only the window or the app was switched, nor on the way to this field's own ✓ or note.
          if (document.activeElement === e.currentTarget || e.relatedTarget?.closest(`[${REGION}]`)) return;
          void editor.commit(true);
        }}
        className="absolute inset-0 w-full bg-transparent p-0 text-inherit outline-none [font:inherit] [letter-spacing:inherit] placeholder:text-ink-2 placeholder:opacity-100"
      />
    </span>
  );
}

/** "Another patient has this phone", with a link to them; under the phone while it's being changed. */
export function SamePhoneNote({ patients }: { patients: LocalPatient[] }) {
  const P = useT().patients;
  if (patients.length === 0) return null;
  return (
    <div {...{ [REGION]: "" }} role="note" aria-label={P.edit.samePhoneLabel} className="mx-3.5 mb-3 flex flex-col gap-1 rounded-field bg-surface-2 p-3 text-subhead text-ink">
      <p className="font-semibold">{P.edit.samePhone}</p>
      <ul>
        {patients.map((p) => (
          <li key={p.patientId}>
            <Link href={patientRoute(p.code)} className="inline-flex min-h-11 items-center text-link">
              <span>
                {p.name || P.noNameYet} · <bdi dir="ltr">{p.code}</bdi>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-footnote text-ink-2">{P.edit.samePerson}</p>
    </div>
  );
}
