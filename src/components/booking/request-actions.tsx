"use client";
/**
 * Approve | Decline for a booking request (M2-F), used in the waiting block's box on the calendar
 * and on Home. After either, the reply is ready: "Send on WhatsApp" opens the patient's chat with
 * the message (a confirmation with the time and address, or "please pick another time" with the
 * same link). The name and phone come from this device; the server never sees them.
 * Offline (O2): the answer waits on this device and is sent when back online; the reply is built from
 * what this device has (the request's time, address and link), so "Send on WhatsApp" works anyway.
 */
import { useEffect, useRef, useState } from "react";
import { formatAs, formatTime } from "@/lib/i18n/format";
import { Button, buttonClass } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { confirmMessage, declineMessage } from "@/lib/booking/messages";
import type { BookingDecision } from "@/lib/booking/types";
import { bookingUrl, whatsappLink } from "@/lib/booking/whatsapp";
import { formatRange } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { Messages } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/client";
import { useOutbox } from "@/components/offline/outbox";
import { SAVED_WILL_SEND } from "@/lib/form-messages";

/** The reply after a decision, for the patient's WhatsApp. */
export function replyFor(
  choice: "approve" | "decline",
  d: BookingDecision,
  name: string | undefined,
  settings: CalendarSettings,
  origin: string,
  T?: Messages["booking"],
): string {
  return choice === "approve"
    ? confirmMessage(name, formatRange(d.start, d.end, settings.timeZone, settings.formatLocale), d.address, T)
    : declineMessage(name, bookingUrl(origin, d.token), T);
}

export function RequestActions({
  appointmentId,
  title,
  start,
  request,
  name,
  phone,
  settings,
  onDecided,
  onClose,
  declineNow = false,
}: {
  appointmentId: string;
  /** The procedure and start, for the waiting change's label ("Approve: Filling, Mon 15 Dec 10:00"; never a name). */
  title: string;
  start: string;
  /** The request as this device has it (time, address, link): the reply when the answer has to wait. */
  request: BookingDecision | undefined;
  /** The patient's name and phone from this device (undefined when not saved here). */
  name: string | undefined;
  phone: string | undefined;
  settings: CalendarSettings;
  /** Approved or declined (the screen reloads; `queued`: it waits on this device, so no reload); the reply stays shown until Done. */
  onDecided: (choice: "approve" | "decline", queued: boolean) => void;
  /** Done, after the reply. */
  onClose: () => void;
  /** Decline at once, without the Approve | Decline buttons (the Inbox's Delete on a waiting
   *  request, after "Decline it?" was confirmed, M2-H). Then the reply as usual. */
  declineNow?: boolean;
}) {
  const t = useT();
  const { send } = useOutbox();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  /** The reply for the patient (none when the answer waits and this device lacks the request's details). */
  const [reply, setReply] = useState<{ choice: "approve" | "decline"; text?: string; queued: boolean }>();

  async function decide(choice: "approve" | "decline") {
    setBusy(true);
    setError(undefined);
    const o = { formatLocale: settings.formatLocale, timeZone: settings.timeZone };
    const when = `${formatAs("day", start, o)} ${formatTime(start, o)}`;
    const label = t.booking.decisionLabel(choice === "approve", title, when);
    const kind = choice === "approve" ? "approveRequest" : "declineRequest";
    let r: Awaited<ReturnType<typeof send<"approveRequest">>>;
    try {
      r = await send({ kind, appointmentId }, label);
    } catch {
      r = { status: "failed", error: t.common.serverUnreachable };
    }
    setBusy(false);
    if (r.status === "failed") return setError(r.error);
    const decision = r.status === "sent" ? r.data : request;
    const origin = window.location.origin;
    setReply({ choice, text: decision && replyFor(choice, decision, name, settings, origin, t.booking), queued: r.status === "queued" });
    onDecided(choice, r.status === "queued");
  }

  // Once, on the first show (a ref, so a re-render or React's double effect in dev doesn't decline twice).
  const declineStarted = useRef(false);
  useEffect(() => {
    if (!declineNow || declineStarted.current) return;
    declineStarted.current = true;
    void decide("decline");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on the first show
  }, [declineNow]);

  if (reply) {
    const wa = { url: settings.booking.whatsappUrl, countryCode: settings.booking.phoneCountryCode };
    return (
      <div className="flex flex-col gap-3 text-subhead text-ink">
        {reply.queued && <p role="status">{SAVED_WILL_SEND}</p>}
        {reply.text !== undefined && (
          <>
            <p role={reply.queued ? undefined : "status"} className="text-headline">
              {reply.choice === "approve"
                ? t.booking.approvedTell
                : reply.queued
                  ? t.booking.declinedTell
                  : t.booking.declinedFreeTell}
            </p>
            <p className="rounded-field bg-surface-2 px-3 py-2.5 break-words select-all">{reply.text}</p>
            <a
              href={whatsappLink(phone ?? "", reply.text, wa)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("filled")}
            >
              {t.booking.sendWhatsApp}
            </a>
          </>
        )}
        <Button variant="tinted" onClick={onClose}>{t.common.done}</Button>
      </div>
    );
  }

  if (declineNow) {
    return (
      <div className="flex flex-col gap-3">
        <FormError message={error} />
        {busy && <p role="status" className="text-subhead text-ink-2">{t.booking.declining}</p>}
        {error && <Button variant="tinted" onClick={onClose}>{t.common.done}</Button>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <FormError message={error} />
      <div className="flex gap-2">
        <Button variant="filled" className="flex-1" onClick={() => decide("approve")} disabled={busy}>{t.booking.approve}</Button>
        <Button variant="tinted" className="flex-1" onClick={() => decide("decline")} disabled={busy}>{t.booking.decline}</Button>
      </div>
    </div>
  );
}
