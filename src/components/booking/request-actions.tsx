"use client";
/**
 * Approve | Decline for a booking request (M2-F), used in the waiting block's box on the calendar
 * and on Home. After either, the reply is ready: "Send on WhatsApp" opens the patient's chat with
 * the message (a confirmation with the time and address, or "please pick another time" with the
 * same link). The name and phone come from this device; the server never sees them.
 */
import { useState } from "react";
import { Button } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { confirmMessage, declineMessage } from "@/lib/booking/messages";
import type { BookingDecision } from "@/lib/booking/types";
import { bookingUrl, whatsappLink } from "@/lib/booking/whatsapp";
import { formatRange } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { approveBookingRequest, declineBookingRequest } from "@/server/booking/actions";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";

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
  name,
  phone,
  settings,
  onDecided,
  onClose,
}: {
  appointmentId: string;
  /** The patient's name and phone from this device (undefined when not saved here). */
  name: string | undefined;
  phone: string | undefined;
  settings: CalendarSettings;
  /** Approved or declined (the screen reloads); the reply stays shown until Done. */
  onDecided: (choice: "approve" | "decline") => void;
  /** Done, after the reply. */
  onClose: () => void;
}) {
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [reply, setReply] = useState<{ choice: "approve" | "decline"; text: string }>();

  async function decide(choice: "approve" | "decline") {
    setBusy(true);
    setError(undefined);
    const r = await (choice === "approve" ? approveBookingRequest : declineBookingRequest)(appointmentId);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setReply({ choice, text: replyFor(choice, r.data, name, settings, window.location.origin) });
    onDecided(choice);
  }

  if (reply) {
    const wa = { url: settings.booking.whatsappUrl, countryCode: settings.booking.phoneCountryCode };
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p role="status" className="font-medium">
          {reply.choice === "approve" ? "Approved. Let the patient know:" : "Declined. The time is free again. Let the patient know:"}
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
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <FormError message={error} />
      <div className="flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => decide("approve")} {...guard("Approve", busy)}>Approve</Button>
        <Button className="flex-1" onClick={() => decide("decline")} {...guard("Decline", busy)}>Decline</Button>
      </div>
      <NeedsInternetNote />
    </div>
  );
}
