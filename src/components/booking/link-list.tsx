"use client";
/**
 * A patient's booking links, newest first (M2-F), on the patient's page: the procedure, the
 * dates, the status, the requested or booked time, and a red trash can to cancel a link that is
 * still waiting. A booked appointment is cancelled on the calendar, not here.
 */
import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { TrashIcon } from "@/components/ui/icons";
import { LINK_STATUS_LABEL } from "@/lib/booking/messages";
import type { BookingLinkSummary } from "@/lib/booking/types";
import { formatDay, formatDuration, formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { cancelBookingLink, listBookingLinks } from "@/server/booking/actions";
import { useConnection } from "@/components/offline/connection";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { withOfflineCopy } from "@/lib/offline/copy";

/** Statuses whose link can still be cancelled. */
const CANCELLABLE = new Set(["open", "requested"]);

export function LinkList({
  userId,
  patientId,
  reload,
  now,
  settings,
  onCancelled,
}: {
  /** Whose device copy (O1). */
  userId: string;
  patientId: string;
  /** Changes when the list should load again (e.g. after Create Link). */
  reload: number;
  now: string;
  settings: CalendarSettings;
  onCancelled: () => void;
}) {
  const [links, setLinks] = useState<BookingLinkSummary[] | null>(null);
  const [error, setError] = useState<string>();
  const [cancelling, setCancelling] = useState<BookingLinkSummary | null>(null);
  const [mine, setMine] = useState(0);
  const { timeZone, formatLocale } = settings;
  const { reportCopy } = useConnection();
  const { guard } = useNeedsInternet();

  // Through the device copy (O1): offline, the list saved earlier (or nothing, quietly).
  useEffect(() => {
    let live = true;
    withOfflineCopy(userId, `patient-links:${patientId}`, () => listBookingLinks(patientId)).then((r) => {
      if (!live) return;
      if (r.ok) {
        setLinks(r.data);
        if (r.savedAt !== null) reportCopy(r.savedAt);
      } else if (!r.offline) setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [userId, patientId, reload, mine, reportCopy]);

  if (error) return <FormError message={error} />;
  if (!links || links.length === 0) return null;

  const day = (d: string) => formatDay(`${d}T12:00:00`, now, timeZone, formatLocale);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">Booking Links</h3>
      <ul className="flex flex-col">
        {links.map((l) => (
          <li
            key={l.id}
            className="relative flex items-center gap-3 py-2.5 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium">
                {l.title} · {formatDuration(l.durationMin)}
              </span>
              <span className="text-zinc-600 dark:text-zinc-400">
                {l.appointment
                  ? formatVisit(l.appointment.start, l.appointment.end, now, timeZone, formatLocale)
                  : `${day(l.dateFrom)} – ${day(l.dateTo)}`}
              </span>
              <span className={l.status === "requested" ? "font-medium" : "text-zinc-600 dark:text-zinc-400"}>
                {LINK_STATUS_LABEL[l.status]}
              </span>
            </span>
            {CANCELLABLE.has(l.status) && (
              <button
                type="button"
                aria-label="Cancel link"
                title="Cancel link"
                onClick={() => setCancelling(l)}
                {...guard("Cancel link")}
                className="inline-flex h-11 min-w-11 items-center justify-center rounded-md text-red-600 disabled:opacity-50 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950"
              >
                <TrashIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
      {cancelling && (
        <CancelLinkDialog
          link={cancelling}
          onClose={() => setCancelling(null)}
          onDone={() => {
            setCancelling(null);
            setMine((n) => n + 1);
            onCancelled();
          }}
        />
      )}
    </section>
  );
}

function CancelLinkDialog({ link, onClose, onDone }: { link: BookingLinkSummary; onClose: () => void; onDone: () => void }) {
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog title="Cancel Link?" onClose={onClose} narrow>
      <div className="flex flex-col gap-4 text-sm">
        <p>
          The patient won&apos;t be able to use this link any more.
          {link.status === "requested" && " The time they asked for is freed."}
        </p>
        <FormError message={error} />
        <div className="flex gap-2">
          <Button
            variant="danger"
            className="flex-1"
            {...guard("Cancel link", busy)}
            onClick={async () => {
              setBusy(true);
              const r = await cancelBookingLink(link.id);
              setBusy(false);
              if (!r.ok) return setError(r.error);
              onDone();
            }}
          >
            Cancel link
          </Button>
          <Button className="flex-1" onClick={onClose}>Keep it</Button>
        </div>
      </div>
    </Dialog>
  );
}
