"use client";
/**
 * Bottom of Account Settings: "Delete My Account" (L3). A red row in its own card, with
 * "Log Out of All Devices". The dialog says what goes, then asks for the password and the word
 * DELETE. After the server has removed everything, this device is wiped too (patient names,
 * saved pages, waiting changes, notifications) and the login page says the account was deleted.
 */
import { useState } from "react";
import { CardRow } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form";
import { DELETE_WORD } from "@/lib/auth/account-constants";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { useT } from "@/lib/i18n/client";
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
  const t = useT();
  const d = t.settings.deleteAccount;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");

  const remove = async () => {
    if (!password || word.trim() !== DELETE_WORD) {
      setError(d.missing(DELETE_WORD));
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
    <>
      <CardRow label={d.row} danger icon={<Icon name="trash" size={18} />} onClick={() => setAsking(true)} />
      {asking && (
        <Dialog title={d.title} onClose={() => !busy && setAsking(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void remove();
            }}
          >
            <div className="flex flex-col gap-2 text-subhead text-ink-2">
              <p>{d.intro}</p>
              <ul className="list-disc ps-5">
                <li>{d.item1}</li>
                <li>{d.item2}</li>
                <li>{d.item3}</li>
                <li>{d.item4}</li>
              </ul>
              <p>{d.formerPartner}</p>
              <p>{d.copyFirst}</p>
            </div>
            <TextField
              label={d.password}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <TextField
              label={d.typeWord(DELETE_WORD)}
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
              <Button type="submit" variant="destructive" className="w-full" disabled={busy}>
                {busy ? "…" : d.confirm}
              </Button>
              <Button variant="plain" onClick={() => setAsking(false)} disabled={busy}>{t.common.cancel}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
