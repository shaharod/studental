"use client";
/**
 * Booking requests (M2-F): an inbox icon at the right of the greeting, on every page after login, with
 * a small red circle counting the requests (no circle when there are none; the icon always stays).
 * Tapping it lists them (soonest first: when, procedure, the patient's name from this device or the
 * code); tapping one gives Approve | Decline and then the WhatsApp reply.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Dialog } from "@/components/ui/dialog";
import { InboxIcon } from "@/components/ui/icons";
import type { BookingRequest } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";

export function RequestsInbox({
  requests,
  now,
  settings,
  userId,
  badgeMax,
}: {
  /** Above this many the circle says "<badgeMax>+" (config nav.requestBadgeMax), so it stays small. */
  badgeMax: number;
  requests: BookingRequest[];
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const router = useRouter();
  const local = useLocalPatients(settings, userId);
  const [listOpen, setListOpen] = useState(false);
  /** The request being decided (kept after the decision, for the reply). */
  const [chosen, setChosen] = useState<BookingRequest | null>(null);
  const { timeZone, formatLocale } = settings;

  const nameOf = (r: BookingRequest) => local.byId.get(r.patientId)?.name;
  const when = (r: BookingRequest) => formatVisit(r.start, r.end, now, timeZone, formatLocale);

  return (
    <>
      <button
        type="button"
        onClick={() => setListOpen(true)}
        aria-label={requests.length === 0 ? "Booking requests" : `Booking requests: ${requests.length}`}
        title="Booking Requests"
        className="relative block rounded-full"
        style={{ color: "var(--foreground)", padding: 4, margin: -4 }}
      >
        <InboxIcon size={24} />
        {requests.length > 0 && (
          <span
            aria-hidden
            className="absolute flex items-center justify-center rounded-full font-semibold text-white"
            // Set here, not with style classes, so a phone with an old cached stylesheet still shows it.
            style={{
              top: -2,
              right: -4,
              minWidth: 18,
              height: 18,
              padding: "0 5px",
              fontSize: 11,
              lineHeight: "18px",
              background: "#dc2626",
              boxShadow: "0 0 0 2px var(--background)",
            }}
          >
            {requests.length > badgeMax ? `${badgeMax}+` : requests.length}
          </span>
        )}
      </button>

      {listOpen && !chosen && (
        <Dialog title="Booking Requests" onClose={() => setListOpen(false)}>
          {requests.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">No booking requests right now.</p>}
          <ul className="flex flex-col">
            {requests.map((r) => (
              <li
                key={r.appointmentId}
                className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
              >
                <button type="button" onClick={() => setChosen(r)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-medium">
                      {r.title} · {nameOf(r) || <span className="font-mono" dir="ltr">{r.patientCode}</span>}
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">{when(r)}</span>
                  </span>
                  <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}

      {chosen && (
        <Dialog title={`Booking Request · ${chosen.title}`} onClose={() => setChosen(null)}>
          <div className="flex flex-col gap-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-zinc-500 dark:text-zinc-400">When</dt>
              <dd>{when(chosen)}</dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Patient</dt>
              <dd>{nameOf(chosen) || <span className="font-mono" dir="ltr">{chosen.patientCode}</span>}</dd>
              {chosen.address && (
                <>
                  <dt className="text-zinc-500 dark:text-zinc-400">Address</dt>
                  <dd>{chosen.address}</dd>
                </>
              )}
            </dl>
            <RequestActions
              appointmentId={chosen.appointmentId}
              name={nameOf(chosen)}
              phone={local.byId.get(chosen.patientId)?.phone}
              settings={settings}
              onDecided={() => router.refresh()}
              onClose={() => setChosen(null)}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
