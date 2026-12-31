"use client";
/**
 * Message for the Patient (user, 2027-01-01): for one of MY coming appointments, also one I booked myself.
 * The message has the day, the time and a link to the appointment's page. The address and note (optional)
 * show on that page, not in the message, so the message can be copied right away; they save when the box
 * is left, and before the window closes.
 */
import { useEffect, useId, useRef, useState } from "react";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { confirmMessage } from "@/lib/booking/messages";
import { bookingUrl } from "@/lib/booking/whatsapp";
import type { CalendarSettings } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { hasWebAddress, NO_LINKS_MESSAGE } from "@/lib/text/no-links";
import { getAppointmentLink, listSavedAddresses, saveAppointmentLinkDetails } from "@/server/booking/actions";
import { MessageBox } from "./message-box";

const input = "sd-input min-w-0 text-base";

export function AppointmentMessage({
  appointmentId,
  start,
  name,
  phone,
  settings,
  onClose,
}: {
  appointmentId: string;
  start: string;
  /** The patient's name and phone from this device (undefined when not saved here). */
  name: string | undefined;
  phone: string | undefined;
  settings: CalendarSettings;
  onClose: () => void;
}) {
  const t = useT();
  const T = t.booking;
  const { offline } = useNeedsInternet();
  const [token, setToken] = useState<string>();
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [addresses, setAddresses] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [savedNow, setSavedNow] = useState(false);
  /** What the server has. */
  const saved = useRef({ address: "", note: "" });
  /** Saves run one after another, so an older text never lands last. */
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const listId = useId();
  const unreachable = t.common.serverUnreachable;

  useEffect(() => {
    let live = true;
    getAppointmentLink(appointmentId).then(
      (r) => {
        if (!live) return;
        if (!r.ok) return setError(r.error);
        saved.current = { address: r.data.address ?? "", note: r.data.note ?? "" };
        setAddress(saved.current.address);
        setNote(saved.current.note);
        setToken(r.data.token);
      },
      () => live && setError(unreachable),
    );
    listSavedAddresses().then((r) => live && r.ok && setAddresses(r.data), () => {});
    return () => {
      live = false;
    };
  }, [appointmentId, unreachable]);

  /** Saves the address and note if they changed. False = not saved (the reason shows). */
  function save(): Promise<boolean> {
    const next = { address: address.trim(), note: note.trim() };
    queue.current = queue.current.then(async () => {
      if (next.address === saved.current.address && next.note === saved.current.note) return true;
      setSavedNow(false);
      if (hasWebAddress(next.address) || hasWebAddress(next.note)) {
        setError(NO_LINKS_MESSAGE);
        return false;
      }
      const r = await saveAppointmentLinkDetails(appointmentId, { address: next.address || null, note: next.note || null }).catch(
        () => ({ ok: false as const, error: unreachable }),
      );
      if (!r.ok) {
        setError(r.error);
        return false;
      }
      saved.current = next;
      setError(undefined);
      setSavedNow(true);
      return true;
    });
    return queue.current;
  }

  /** Closing with something unsaved tries once more; if that fails, the window stays and says why. */
  const refused = useRef("");
  async function close() {
    const now = `${address}\n${note}`;
    if (!token || refused.current === now || (await save())) return onClose();
    refused.current = now; // closing again leaves without saving
  }

  return (
    <Dialog title={T.messageTitle} onClose={close}>
      <div className="flex flex-col gap-4">
        {!token && !error && <p role="status" className="text-subhead text-ink-2">{T.preparing}</p>}
        {token && (
          <>
            <MessageBox
              message={confirmMessage(name, start, bookingUrl(window.location.origin, token), settings, T)}
              phone={phone}
              settings={settings}
            />
            <p className="text-footnote text-ink-2">{T.pageShows}</p>
            <label className="flex flex-col gap-1.5">
              <span className="text-footnote font-medium text-ink-2">{T.address}</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} onBlur={save} list={listId} disabled={offline}
                maxLength={settings.booking.addressMaxLength} autoComplete="off" placeholder={T.addressPlaceholder} className={input} />
              <datalist id={listId}>
                {addresses.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-footnote font-medium text-ink-2">{T.note}</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} rows={2} disabled={offline}
                maxLength={settings.booking.noteMaxLength} placeholder={T.notePlaceholder} className={input} />
              <span className="text-footnote text-ink-2">{T.patientSees}</span>
            </label>
            {/* Always takes its room: a line that comes and goes would move × away under the finger. */}
            <div className="min-h-9 text-footnote">
              {error ? (
                <p role="alert" className="text-danger">{error}</p>
              ) : (
                savedNow && <p role="status" className="text-ink-2">{T.detailsSaved}</p>
              )}
            </div>
          </>
        )}
        {!token && <FormError message={error} />}
        <NeedsInternetNote />
      </div>
    </Dialog>
  );
}
