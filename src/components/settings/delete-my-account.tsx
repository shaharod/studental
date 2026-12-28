"use client";
/**
 * Bottom of Account Settings: "Delete My Account" (L3). Plain red text, set apart, like
 * "Log out of all devices". The dialog says what goes, then asks for the password and the word
 * DELETE. After the server has removed everything, this device is wiped too (patient names,
 * saved pages, waiting changes, notifications) and the login page says the account was deleted.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { DELETE_WORD } from "@/lib/auth/account-constants";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { deleteMyAccount } from "@/server/auth/account-actions";

/** Removes one of this account's databases on this device (patient names and phones; this device's key pair). */
function deleteLocalDb(dbName: string, userId: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve();
    const req = indexedDB.deleteDatabase(`${dbName}-${userId}`);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

export function DeleteMyAccount({
  userId,
  patientsDbName,
  keyDbName,
  loginHref,
}: {
  userId: string;
  patientsDbName: string;
  /** config devices.localDbName: this device's key pair (Revision 4). */
  keyDbName: string;
  loginHref: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");

  const remove = async () => {
    if (!password || word.trim() !== DELETE_WORD) {
      setError(`Please enter your password and type ${DELETE_WORD}.`);
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await deleteMyAccount(password, word);
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    // The account is gone: now this device forgets it too.
    await turnOffOnLogout().catch(() => {});
    await clearOutboxOnLogout().catch(() => {});
    await wipeOfflineData().catch(() => {});
    await deleteLocalDb(patientsDbName, userId);
    await deleteLocalDb(keyDbName, userId);
    window.location.assign(loginHref);
  };

  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="self-start text-sm font-medium text-red-700 hover:underline dark:text-red-300"
      >
        Delete My Account
      </button>
      {asking && (
        <Dialog title="Delete My Account?" onClose={() => !busy && setAsking(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void remove();
            }}
          >
            <div className="flex flex-col gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <p>This removes everything of yours from Studental, at once and for good:</p>
              <ul className="list-disc ps-5">
                <li>your account, calendar, open slots and templates</li>
                <li>your patients and their appointments (your partners lose the ones you share with them; upcoming ones you assist in stay theirs, without you)</li>
                <li>your courses and logged procedures, booking links and requests</li>
                <li>patient names and phones on this device</li>
              </ul>
              <p>Past appointments your partners own keep you as &quot;a former partner&quot;. Other devices keep their names until you delete them there.</p>
              <p>Want a copy first? Use Download My Data.</p>
            </div>
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Field
              label={`Type ${DELETE_WORD} to confirm`}
              name="confirm"
              required
              autoComplete="off"
              autoCapitalize="characters"
              dir="ltr"
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
            <FormError message={error} />
            <div className="flex flex-col gap-2">
              <Button type="submit" variant="danger" className="w-full" disabled={busy}>
                {busy ? "…" : "Delete Everything"}
              </Button>
              <Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
