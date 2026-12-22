"use client";
/**
 * Send Booking Link (M2-F), on one of MY patients' pages.
 *
 * Meredith fills in the procedure, the length, an optional partner and course, the dates, and an
 * optional address and note. The app then lists the windows she can offer (her open slots cut
 * into back-to-back windows of exactly that length; with a partner, times we're both open), all
 * ticked. Create Link makes the link; the next screen opens WhatsApp to the patient with a ready
 * message, or copies it.
 *
 * PRIVACY: the patient's name and phone come from this device and go only into the WhatsApp
 * message. The server gets the patient's id, never the name or phone.
 */
import { DateTime } from "luxon";
import { useEffect, useId, useState } from "react";
import { CourseField, useCourseChoices } from "@/components/courses/course-field";
import { TitleField } from "@/components/calendar/title-field";
import { Button, Dialog } from "@/components/ui/dialog";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { FormError, RequiredMark, REQUIRED_MISSING } from "@/components/ui/form";
import { inviteMessage } from "@/lib/booking/messages";
import type { BookingWindow } from "@/lib/booking/types";
import { bookingUrl, whatsappLink } from "@/lib/booking/whatsapp";
import { patientNameIn } from "@/lib/calendar/title";
import { formatDuration } from "@/lib/calendar/time";
import type { CalendarSettings, Person } from "@/lib/calendar/types";
import { createBookingLink, fetchWindowCandidates, listSavedAddresses } from "@/server/booking/actions";
import { WindowList, windowKey } from "./window-list";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { NEEDS_INTERNET } from "@/lib/form-messages";
import { NO_LINKS_MESSAGE, hasWebAddress } from "@/lib/text/no-links";

const NO_PARTNER = "";
const input =
  "w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function SendLinkDialog({
  patientId,
  name,
  phone,
  patientNames,
  partners,
  settings,
  onClose,
  onCreated,
}: {
  patientId: string;
  /** The patient's name and phone, from this device (for the WhatsApp message only). */
  name: string | undefined;
  phone: string | undefined;
  /** All my patients' names on this device: the procedure may not contain one. */
  patientNames: string[];
  partners: Person[];
  settings: CalendarSettings;
  onClose: () => void;
  /** The link was made (the page reloads its link list). */
  onCreated: () => void;
}) {
  const { guard } = useNeedsInternet();
  const b = settings.booking;
  const { timeZone, formatLocale } = settings;
  const today = DateTime.now().setZone(timeZone).toISODate()!;
  const lastDay = (from: string) => DateTime.fromISO(from).plus({ days: b.maxRangeDays - 1 }).toISODate()!;

  const [title, setTitle] = useState("");
  const [durationMin, setDurationMin] = useState(b.defaultDurationMin);
  const [withId, setWithId] = useState(NO_PARTNER);
  const courses = useCourseChoices();
  const [courseId, setCourseId] = useState("");
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [addresses, setAddresses] = useState<string[]>([]);
  const addressListId = useId();

  /** The windows for `key` (the fields they depend on); null while loading. */
  const [found, setFound] = useState<{ key: string; windows: BookingWindow[] | null; error?: string }>();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** The made link (the second screen). */
  const [link, setLink] = useState<string>();

  useEffect(() => {
    listSavedAddresses().then((r) => r.ok && setAddresses(r.data), () => {}); // offline: none
  }, []);

  // The date range is usable: both dates, To not before From, at most maxRangeDays.
  const rangeOk = !!dateFrom && !!dateTo && dateTo >= dateFrom && dateTo <= lastDay(dateFrom);
  const rangeNote =
    dateFrom && dateTo && dateTo < dateFrom
      ? "“To” is before “From”."
      : dateFrom && dateTo && !rangeOk
        ? `At most ${b.maxRangeDays} days.`
        : undefined;
  const key = `${durationMin} ${dateFrom} ${dateTo} ${withId}`;
  const windows = found?.key === key ? found.windows : null;

  // Ask for the windows again (after a short pause) whenever what they depend on changes.
  useEffect(() => {
    if (!rangeOk) return;
    let live = true;
    const timer = setTimeout(async () => {
      setFound({ key, windows: null });
      const r = await fetchWindowCandidates({ durationMin, dateFrom, dateTo, partnerId: withId || null }).catch(
        () => ({ ok: false as const, error: NEEDS_INTERNET }),
      );
      if (!live) return;
      if (!r.ok) return setFound({ key, windows: [], error: r.error });
      setFound({ key, windows: r.data });
      setTicked(new Set(r.data.map(windowKey))); // all ticked
    }, settings.partnerCheckDelayMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, rangeOk, durationMin, dateFrom, dateTo, withId, settings.partnerCheckDelayMs]);

  // Length choices: every grid step from the shortest to the longest appointment.
  const lengths: number[] = [];
  for (let m = settings.minDurationMin; m <= settings.maxDurationMin; m += settings.gridMin) lengths.push(m);

  async function create() {
    if (!title.trim() || !rangeOk) return setError(REQUIRED_MISSING);
    if (patientNameIn(title, patientNames, settings.nameCheckMinLetters)) {
      return setError("The procedure looks like it contains a patient's name. Write the procedure only.");
    }
    // Anti-scam (M5): no links in what the patient sees (the database refuses them too).
    if ([title, address, note].some((t) => hasWebAddress(t))) return setError(NO_LINKS_MESSAGE);
    const chosen = (windows ?? []).filter((w) => ticked.has(windowKey(w)));
    if (chosen.length === 0) return setError("Please tick at least one time.");
    setBusy(true);
    setError(undefined);
    const r = await createBookingLink({
      patientId,
      title: title.trim(),
      durationMin,
      partnerId: withId || null,
      courseId: courseId || null,
      dateFrom,
      dateTo,
      address: address.trim() || null,
      note: note.trim() || null,
      windows: chosen,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setLink(bookingUrl(window.location.origin, r.data.token));
    onCreated();
  }

  if (link) return <LinkReady link={link} name={name} phone={phone} settings={settings} onClose={onClose} />;

  return (
    <Dialog title="Send Booking Link" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TitleField value={title} maxLength={settings.titleMaxLength} onChange={setTitle} note={false}
          first={courses.find((c) => c.id === courseId)?.procedures} />

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Length<RequiredMark /></span>
            <select value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className={input}>
              {lengths.map((m) => (
                <option key={m} value={m}>{formatDuration(m)}</option>
              ))}
            </select>
          </label>
          {partners.length > 0 && (
            <label className="flex flex-1 flex-col gap-1 text-sm">
              <span className="font-medium">With</span>
              <select aria-label="With" value={withId} onChange={(e) => setWithId(e.target.value)} className={input}>
                <option value={NO_PARTNER}>No partner</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <CourseField choices={courses} value={courseId} onChange={setCourseId} />

        <div className="flex flex-col gap-1">
          <div className="grid grid-cols-2 gap-3 text-sm" dir="ltr">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="font-medium">From<RequiredMark /></span>
              <input type="date" required min={today} value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)} className={`sd-datetime ${input}`} />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="font-medium">To<RequiredMark /></span>
              <input type="date" required min={dateFrom || today} max={dateFrom ? lastDay(dateFrom) : undefined}
                value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`sd-datetime ${input}`} />
            </label>
          </div>
          {rangeNote && <p className="text-xs text-red-700 dark:text-red-300">{rangeNote}</p>}
        </div>

        {/* The windows, once the dates are set. */}
        {rangeOk && (
          <section aria-label="Times to offer" className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Times to Offer</h3>
            {found?.error ? (
              <FormError message={found.error} />
            ) : windows === null ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Finding times…</p>
            ) : windows.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                No open time of {formatDuration(durationMin)}
                {withId ? ` shared with ${partners.find((p) => p.id === withId)?.name}` : ""} in these dates. Add open
                slots in the calendar, or choose other dates.
              </p>
            ) : (
              <WindowList windows={windows} ticked={ticked} onChange={setTicked} timeZone={timeZone} formatLocale={formatLocale} />
            )}
          </section>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Address (optional)</span>
          <input value={address} onChange={(e) => setAddress(e.target.value)} list={addressListId}
            maxLength={b.addressMaxLength} autoComplete="off" placeholder="e.g. Clinic 3, second floor" className={input} />
          <datalist id={addressListId}>
            {addresses.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Note for the Patient (optional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={b.noteMaxLength} rows={2}
            placeholder="e.g. Bring your X-rays" className={input} />
          <span className="text-xs text-zinc-600 dark:text-zinc-400">The patient sees the address and note. Don&apos;t write names, phone numbers or links.</span>
        </label>

        <FormError message={error} />
        <Button variant="primary" onClick={create} {...guard("Create Link", busy || windows === null)}>Create Link</Button>
        <NeedsInternetNote />
      </div>
    </Dialog>
  );
}

/** The made link: open WhatsApp to the patient with the message, or copy the message. */
function LinkReady({
  link,
  name,
  phone,
  settings,
  onClose,
}: {
  link: string;
  name: string | undefined;
  phone: string | undefined;
  settings: CalendarSettings;
  onClose: () => void;
}) {
  const message = inviteMessage(name, link);
  const wa = { url: settings.booking.whatsappUrl, countryCode: settings.booking.phoneCountryCode };
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopyError("Couldn't copy. Select the message and copy it yourself.");
    }
  }

  return (
    <Dialog title="Link Ready" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <p className="rounded-lg bg-zinc-100 px-3 py-2 break-words select-all dark:bg-zinc-800">{message}</p>
        {!phone && <p className="text-zinc-600 dark:text-zinc-400">No phone saved for this patient: WhatsApp will ask which chat.</p>}
        <a
          href={whatsappLink(phone ?? "", message, wa)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg bg-zinc-900 px-4 py-2 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Send on WhatsApp
        </a>
        <Button onClick={copy} className="inline-flex items-center justify-center gap-2">
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied ? "Copied" : "Copy Message"}
        </Button>
        <FormError message={copyError} />
      </div>
    </Dialog>
  );
}
