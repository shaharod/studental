"use client";
/**
 * Home: "N booking requests ›" (M2-F), when patients picked times on my booking links. Tapping it
 * lists them (soonest first: when, procedure, the patient's name from this device or the code);
 * tapping one gives Approve | Decline and then the WhatsApp reply. Shows nothing without requests.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Dialog } from "@/components/ui/dialog";
import type { BookingRequest } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";

export function RequestsSection({
  requests,
  now,
  settings,
  userId,
}: {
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

  if (requests.length === 0 && !chosen) return null;
  const nameOf = (r: BookingRequest) => local.byId.get(r.patientId)?.name;
  const when = (r: BookingRequest) => formatVisit(r.start, r.end, now, timeZone, formatLocale);

  return (
    <>
      {requests.length > 0 && (
        <button
          type="button"
          onClick={() => setListOpen(true)}
          className="flex items-center gap-3 rounded-xl border border-dashed border-zinc-400 px-4 py-3 text-left dark:border-zinc-500"
        >
          <span className="flex-1 font-semibold">
            {requests.length === 1 ? "1 booking request" : `${requests.length} booking requests`}
          </span>
          <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
        </button>
      )}

      {listOpen && !chosen && (
        <Dialog title="Booking Requests" onClose={() => setListOpen(false)}>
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
