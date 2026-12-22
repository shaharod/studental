"use client";
/**
 * My full name at the top of Account Settings, with a pencil next to it: "Edit Name" (first name,
 * last name). My partner sees my first name around the app.
 */
import { useRouter } from "next/navigation";
import { RequiredMark, useFormCheck } from "@/components/ui/form";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { PencilIcon } from "@/components/ui/icons";
import { setMyName, type MyName as Name } from "@/server/profile/actions";

export function MyName({ name, maxLength }: { name: Name; maxLength: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(name.firstName);
  const [last, setLast] = useState(name.lastName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = useFormCheck();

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

  const input = "rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
  return (
    <>
      <div className="flex items-center gap-1">
        <p className="text-lg font-semibold">{`${name.firstName} ${name.lastName}`.trim()}</p>
        <button
          type="button"
          onClick={start}
          aria-label="Edit name"
          title="Edit name"
          className="rounded-md p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <PencilIcon />
        </button>
      </div>
      {open && (
        <Dialog title="Edit Name" onClose={() => !busy && setOpen(false)} narrow>
          <form {...check.props} onSubmit={save} className="flex flex-col gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="font-medium">
                First name
                <RequiredMark />
              </span>
              <input value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={maxLength} autoComplete="given-name" className={input} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-medium">
                Last name
                <RequiredMark />
              </span>
              <input value={last} onChange={(e) => setLast(e.target.value)} required maxLength={maxLength} autoComplete="family-name" className={input} />
            </label>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Your partner sees your first name. When you change it, your partners are told your old and new name.</p>
            {(check.message ?? error) && <p role="alert" className="text-red-700 dark:text-red-300">{check.message ?? error}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <Button onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={busy}>Save</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
