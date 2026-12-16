"use client";
/**
 * Approve | Decline for a booking request (M2-F), used in the waiting block's box on the calendar
 * and on Home. After either, the reply is ready: "Send on WhatsApp" opens the patient's chat with
 * the message (a confirmation with the time and address, or "please pick another time" with the
 * same link). The name and phone come from this device; the server never sees them.
 * Offline (O2): the answer waits on this device and is sent when back online; the reply is built from
 * what this device has (the request's time, address and link), so "Send on WhatsApp" works anyway.
 */
import { useState } from "react";
import { DateTime } from "luxon";
import { Button } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { confirmMessage, declineMessage } from "@/lib/booking/messages";
import type { BookingDecision } from "@/lib/booking/types";
import { bookingUrl, whatsappLink } from "@/lib/booking/whatsapp";
import { formatRange } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { useOutbox } from "@/components/offline/outbox";
import { SAVED_WILL_SEND } from "@/lib/form-messages";

/** The reply after a decision, for the patient's WhatsApp. */
export function replyFor(
  choice: "approve" | "decline",
  d: BookingDecision,
  name: string | undefined,
  settings: CalendarSettings,
  origin: string,
): string {
  return choice === "approve"
    ? confirmMessage(name, formatRange(d.start, d.end, settings.timeZone, settings.formatLocale), d.address)
    : declineMessage(name, bookingUrl(origin, d.token));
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
}) {
  const { send } = useOutbox();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  /** The reply for the patient (none when the answer waits and this device lacks the request's details). */
  const [reply, setReply] = useState<{ choice: "approve" | "decline"; text?: string; queued: boolean }>();

  async function decide(choice: "approve" | "decline") {
    setBusy(true);
    setError(undefined);
    const when = DateTime.fromISO(start, { zone: settings.timeZone }).setLocale(settings.formatLocale).toFormat("ccc d LLL HH:mm");
    const label = `${choice === "approve" ? "Approve" : "Decline"}: ${title}, ${when}`;
    const kind = choice === "approve" ? "approveRequest" : "declineRequest";
    let r: Awaited<ReturnType<typeof send<"approveRequest">>>;
    try {
      r = await send({ kind, appointmentId }, label);
    } catch {
      r = { status: "failed", error: "Couldn't reach the server. Please try again." };
    }
    setBusy(false);
    if (r.status === "failed") return setError(r.error);
    const decision = r.status === "sent" ? r.data : request;
    const origin = window.location.origin;
    setReply({ choice, text: decision && replyFor(choice, decision, name, settings, origin), queued: r.status === "queued" });
    onDecided(choice, r.status === "queued");
  }

  if (reply) {
    const wa = { url: settings.booking.whatsappUrl, countryCode: settings.booking.phoneCountryCode };
    return (
      <div className="flex flex-col gap-3 text-sm">
        {reply.queued && <p role="status">{SAVED_WILL_SEND}</p>}
        {reply.text !== undefined && (
          <>
            <p role={reply.queued ? undefined : "status"} className="font-medium">
              {reply.choice === "approve"
                ? "Approved. Let the patient know:"
                : reply.queued
                  ? "Declined. Let the patient know:"
                  : "Declined. The time is free again. Let the patient know:"}
            </p>
            <p className="rounded-lg bg-zinc-100 px-3 py-2 break-words select-all dark:bg-zinc-800">{reply.text}</p>
            <a
              href={whatsappLink(phone ?? "", reply.text, wa)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-zinc-900 px-4 py-2 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              Send on WhatsApp
            </a>
          </>
        )}
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <FormError message={error} />
      <div className="flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => decide("approve")} disabled={busy}>Approve</Button>
        <Button className="flex-1" onClick={() => decide("decline")} disabled={busy}>Decline</Button>
      </div>
    </div>
  );
}
