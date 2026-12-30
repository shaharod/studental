"use client";
/**
 * A patient's booking links, newest first (M2-F), on the patient's page: the procedure, the
 * dates, the status, the requested or booked time, and a red trash can to cancel a link that is
 * still waiting. A booked appointment is cancelled on the calendar, not here.
 */
import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { Card, SectionHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { useT } from "@/lib/i18n/client";
import type { BookingLinkSummary } from "@/lib/booking/types";
import { formatDuration, formatVisit } from "@/lib/calendar/time";
import { formatDateRange } from "@/lib/i18n/format";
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
  const t = useT();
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

  return (
    <section className="mt-1.5">
      <SectionHeader title={t.booking.links} />
      <Card>
        <ul className="flex flex-col divide-y-[0.5px] divide-separator">
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-3 ps-3.5 pe-1.5">
              <span aria-hidden className="flex h-11.5 w-11 shrink-0 items-center justify-center rounded-field border-[1.5px] border-dashed border-ink-3 text-ink-2">
                <Icon name="link" size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.75">
                <span className="text-body font-semibold text-ink">
                  {l.title} · {formatDuration(l.durationMin, t.calendar.duration)}
                </span>
                <span className="text-footnote text-ink-2">
                  {l.appointment
                    ? formatVisit(l.appointment.start, l.appointment.end, now, timeZone, formatLocale)
                    : t.booking.anyTime(formatDateRange(l.dateFrom, l.dateTo, now, formatLocale))}
                </span>
                {/* A request waiting for my answer stands out. */}
                <span className={`rounded-full px-2 py-0.75 text-caption font-semibold ${l.status === "requested" ? "bg-accent-tint text-link" : "bg-fill text-ink-2"}`}>
                  {t.booking.linkStatus[l.status]}
                </span>
              </span>
              {CANCELLABLE.has(l.status) && (
                <button
                  type="button"
                  aria-label={t.booking.cancelLink}
                  title={t.booking.cancelLink}
                  onClick={() => setCancelling(l)}
                  {...guard(t.booking.cancelLink)}
                  className="sd-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-danger [--sd-press-bg:var(--sd-danger)] disabled:opacity-50"
                >
                  <Icon name="trash" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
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
  const t = useT();
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog title={t.booking.cancelLinkTitle} onClose={onClose} narrow>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <p>
          {t.booking.cancelLinkBody}
          {link.status === "requested" && ` ${t.booking.cancelLinkFreed}`}
        </p>
        <FormError message={error} />
        <div className="flex gap-2">
          <Button
            variant="destructive"
            className="flex-1"
            {...guard(t.booking.cancelLink, busy)}
            onClick={async () => {
              setBusy(true);
              const r = await cancelBookingLink(link.id);
              setBusy(false);
              if (!r.ok) return setError(r.error);
              onDone();
            }}
          >
            {t.booking.cancelLink}
          </Button>
          <Button variant="tinted" className="flex-1" onClick={onClose}>{t.booking.keepIt}</Button>
        </div>
      </div>
    </Dialog>
  );
}
