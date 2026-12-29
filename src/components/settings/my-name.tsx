"use client";
/**
 * The card at the top of Account Settings: my initials, full name and email. Tapping it opens
 * "Edit Name" (first name, last name). My partner sees my first name around the app.
 */
import { useRouter } from "next/navigation";
import { useFormCheck } from "@/components/ui/form";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { ChevronRightIcon } from "@/components/ui/icons";
import { initials } from "@/lib/greeting";
import { setMyName, type MyName as Name } from "@/server/profile/actions";

export function MyName({ name, email, maxLength }: { name: Name; email?: string; maxLength: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(name.firstName);
  const [last, setLast] = useState(name.lastName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = useFormCheck();

  const full = `${name.firstName} ${name.lastName}`.trim();

  function start() {
    setFirst(name.firstName);
    setLast(name.lastName);
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await setMyName(first, last);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Card>
        <button
          type="button"
          onClick={start}
          aria-label="Edit name"
          aria-describedby="my-name my-email"
          title="Edit name"
          className="flex w-full items-center gap-3 px-4 py-3 text-start active:bg-fill"
        >
          <span aria-hidden className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-fill text-section font-semibold text-ink">
            {initials(full)}
          </span>
          <span className="min-w-0 flex-1">
            <span id="my-name" className="block truncate text-section font-semibold text-ink">{full}</span>
            <span id="my-email" className="block truncate text-subhead text-ink-2" dir="ltr">{email}</span>
          </span>
          <span aria-hidden className="sd-flip-rtl shrink-0 text-ink-3">
            <ChevronRightIcon size={16} />
          </span>
        </button>
      </Card>
      {open && (
        <Dialog title="Edit Name" onClose={() => !busy && setOpen(false)} narrow>
          <form {...check.props} onSubmit={save} className="flex flex-col gap-3 text-subhead text-ink">
            <TextField label="First name" value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={maxLength} autoComplete="given-name" />
            <TextField label="Last name" value={last} onChange={(e) => setLast(e.target.value)} required maxLength={maxLength} autoComplete="family-name" />
            <p className="text-footnote text-ink-2">Your partner sees your first name. When you change it, your partners are told your old and new name.</p>
            {(check.message ?? error) && <p role="alert" className="text-danger">{check.message ?? error}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" variant="filled" disabled={busy}>Save</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
