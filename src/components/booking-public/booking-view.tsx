"use client";
/**
 * The patient's booking page (/b/<code>). The patient never logs in and never types anything:
 * they pick a day, then a time, and tap Request (one button, with the chosen time on it). After that the page shows only the
 * state: Waiting → Confirmed, or "no longer active".
 *
 * PRIVACY: `booking` holds the owner's name, the length, address, note and times; once confirmed also the
 * procedure and the patient's code (small, at the bottom). Never a name or phone.
 */
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { requestBookingAction } from "@/app/b/[token]/actions";
import { Pill } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icons";
import { FormError } from "@/components/ui/form";
import type { BookingWindow, PublicBooking } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import type { TurnstileWidgetProps } from "@/lib/security/turnstile-widget";
import { firstName, formatHours, formatStart, groupByDay } from "./format";
import { useT } from "@/lib/i18n/client";
import { initials } from "@/lib/greeting";
import { BookingPrivacyLine } from "./privacy-line";
import { TurnstileSlot } from "./turnstile-slot";
import { FitLine } from "@/components/ui/fit-line";

export type PublicBookingSettings = { timeZone: string; formatLocale: string };

/** `widget`: the human check (Turnstile), or null when it is off. */
type Props = { token: string; booking: PublicBooking; now: string; settings: PublicBookingSettings; widget: TurnstileWidgetProps | null };

const SMALL_TITLE = "text-footnote font-semibold tracking-wide text-ink-2 uppercase";

export function BookingView({ token, booking, now, settings, widget }: Props) {
  const T = useT().bookingPublic;
  if (booking.state === "inactive") {
    return (
      <div className="flex w-full flex-1 flex-col gap-5 lg:sd-lone-card lg:w-120 lg:flex-none lg:p-7.5">
        <div className="flex items-center gap-3">
          <Tooth />
          <FitLine className="text-title text-ink">{T.titleNoName}</FitLine>
        </div>
        <Card className="p-4 lg:rounded-none lg:p-0 lg:shadow-none">
          <p className="text-body text-ink">{T.inactive(booking.ownerName ? firstName(booking.ownerName) : null)}</p>
        </Card>
        <BookingPrivacyLine className="mt-auto pt-4 lg:hidden" />
      </div>
    );
  }

  const first = firstName(booking.ownerName);
  return (
    <div className="flex w-full flex-1 flex-col gap-5 lg:sd-lone-card lg:grid lg:w-205 lg:flex-none lg:grid-cols-[18.75rem_minmax(0,1fr)] lg:gap-0 lg:overflow-hidden">
      {/* Who, how long, where. Computers: a tinted column at the start. */}
      <div className="flex flex-col gap-5 lg:gap-3.5 lg:bg-accent-tint lg:p-7.5">
        <div className="flex items-center gap-3">
          <Tooth className="lg:hidden" />
          <h1 className="min-w-0 flex-1">
            <span className={`block ${SMALL_TITLE}`}>{T.titleBefore}</span>{" "}
            <span className="flex items-center gap-3 lg:mt-3.5">
              <span aria-hidden className="hidden h-13 w-13 shrink-0 items-center justify-center rounded-full bg-surface text-lg font-semibold text-link lg:flex">
                {initials(booking.ownerName)}
              </span>
              <FitLine as="span" className="block min-w-0 flex-1 text-title font-bold text-ink">{booking.ownerName}</FitLine>
            </span>
          </h1>
        </div>
        <Card className="lg:overflow-visible lg:rounded-none lg:bg-transparent lg:shadow-none">
          <dl className="px-4 py-1 lg:flex lg:flex-col lg:gap-2.5 lg:p-0">
            {booking.state === "confirmed" && booking.procedure && <Detail icon="tooth" name={T.procedure}>{booking.procedure}</Detail>}
            <Detail icon="clock" name={T.length}>{T.aboutLength(booking.durationMin)}</Detail>
            {booking.address && <Detail icon="pin" name={T.address}>{booking.address}</Detail>}
            {booking.note && <Detail icon="note" name={T.note}>{booking.note}</Detail>}
          </dl>
        </Card>
        <p className="mt-auto hidden pt-6 text-caption text-ink-2 lg:block">{T.privacy}</p>
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:p-7.5">
        {booking.state === "choose" ? (
          <ChooseTime token={token} windows={booking.windows} first={first} now={now} settings={settings} widget={widget} />
        ) : (
          <Status booking={booking} first={first} now={now} settings={settings} />
        )}
        {booking.state === "confirmed" && booking.patientCode && (
          <p className="mt-auto px-4 pt-4 text-caption text-ink-2 lg:px-0">
            {T.patientCode} <bdi dir="ltr" className="font-mono whitespace-nowrap">{booking.patientCode}</bdi>
          </p>
        )}
      </div>
      <BookingPrivacyLine className="mt-auto pt-4 lg:hidden" />
    </div>
  );
}

function Tooth({ className = "" }: { className?: string }) {
  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-accent-tint text-link ${className}`}>
      <Icon name="toothMark" size={26} />
    </span>
  );
}

/** One line of the details: an icon and its text (the icon's word is read out and shown as a tooltip). */
function Detail({ icon, name, children }: { icon: IconName; name: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-start gap-3 border-separator py-2.5 not-first:border-t-[0.5px] lg:min-h-0 lg:gap-2.5 lg:border-none lg:py-0">
      <dt title={name} className="flex h-6 shrink-0 items-center text-link">
        <Icon name={icon} size={20} />
        <span className="sr-only">{name}</span>
      </dt>
      <dd className="min-w-0 flex-1 text-base break-words whitespace-pre-line text-ink">{children}</dd>
    </div>
  );
}

function ChooseTime({
  token,
  windows,
  first,
  now,
  settings,
  widget,
}: {
  token: string;
  windows: BookingWindow[];
  first: string;
  now: string;
  settings: PublicBookingSettings;
  widget: TurnstileWidgetProps | null;
}) {
  const T = useT().bookingPublic;
  const { timeZone, formatLocale } = settings;
  const days = groupByDay(windows, now, timeZone, formatLocale);
  const [dayChoice, setDayChoice] = useState<string | null>(null);
  const [pickedStart, setPickedStart] = useState<string | null>(null);
  const [message, setMessage] = useState<string>();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // A human-check token works once: after each Request that doesn't end the flow, a fresh widget.
  const [tries, setTries] = useState(0);
  const [pending, startTransition] = useTransition();
  const strip = useSidewaysWheel();

  // The first day until another is tapped (or if, after "taken", the chosen one has no times left).
  const day = days.find((d) => d.date === dayChoice) ?? days[0];
  const picked = day?.windows.find((w) => w.start === pickedStart);

  if (!day) {
    return (
      <Card className="p-4 lg:rounded-none lg:p-0 lg:shadow-none">
        <p className="text-body text-ink">{T.noTimes(first)}</p>
      </Card>
    );
  }

  const hour = (w: BookingWindow) => formatStart(w, timeZone);
  // With the human check on, Request waits until the check has passed.
  const humanChecked = !widget || turnstileToken !== null;
  const request = (start: string) =>
    startTransition(async () => {
      const result = await requestBookingAction(token, start, turnstileToken);
      if (result.ok) return; // the page reloads into Waiting
      setMessage(T.failed[result.reason]);
      setTurnstileToken(null);
      setTries((n) => n + 1);
      if (result.reason === "taken") setPickedStart(null);
    });

  return (
    <>
      <section aria-labelledby="booking-days" className="flex flex-col gap-2">
        <h2 id="booking-days" className={SMALL_TITLE}>{T.chooseDay}</h2>
        {/* One line that slides sideways when there are many days (phone: to the screen's edges). */}
        <div ref={strip} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-px [scrollbar-width:none] lg:mx-0 lg:px-0">
          {days.map((d) => {
            const on = d.date === day.date;
            return (
              <button
                key={d.date}
                type="button"
                aria-pressed={on}
                aria-label={d.label}
                disabled={pending}
                onClick={() => {
                  setDayChoice(d.date);
                  setPickedStart(null);
                  setMessage(undefined);
                }}
                className={`sd-press flex h-17 max-w-28 min-w-14 flex-1 flex-col items-center justify-center rounded-[14px] ${
                  on ? "bg-accent text-on-accent" : "bg-surface text-ink ring-1 ring-separator ring-inset lg:bg-surface-2 lg:ring-0"
                }`}
              >
                <span className="text-caption font-semibold">{d.weekday}</span>
                <span className="text-xl leading-tight font-bold tabular-nums">{d.dayOfMonth}</span>
                <span className="text-[0.6875rem]">{d.month}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="booking-times" className="flex flex-col gap-2">
        <h2 id="booking-times" className={SMALL_TITLE}>{T.chooseTime}</h2>
        <ul className="grid grid-cols-3 gap-2 lg:grid-cols-4">
          {day.windows.map((w) => {
            const on = w.start === picked?.start;
            return (
              <li key={w.start}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={formatHours(w, timeZone, formatLocale)}
                  disabled={pending}
                  onClick={() => {
                    setPickedStart(w.start);
                    setMessage(undefined);
                  }}
                  className={`sd-press h-11 w-full rounded-xl text-base font-semibold tabular-nums lg:h-11.5 ${on ? "bg-accent text-on-accent" : "bg-accent-tint text-link"}`}
                >
                  {hour(w)}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {picked && widget && <TurnstileSlot key={tries} widget={widget} onToken={setTurnstileToken} />}
      <FormError message={message} />
      <button
        type="button"
        disabled={!picked || pending || !humanChecked}
        onClick={() => picked && request(picked.start)}
        className={`sd-press h-12.5 w-full shrink-0 rounded-xl px-3 text-body font-semibold ${
          picked ? "bg-accent text-on-accent [--sd-press-bg:var(--sd-accent-pressed)] [--sd-press-ink:var(--sd-on-accent)] disabled:opacity-50" : "bg-fill text-ink-3"
        }`}
      >
        {pending ? "…" : picked ? T.requestAt(`${day.label}, ${hour(picked)}`) : T.request}
      </button>
    </>
  );
}

/**
 * With a mouse, turning the wheel over the row slides it sideways (a mouse has no other way to do that).
 * At the row's end the wheel moves the page again. Phones, and wheels that go sideways, work by themselves.
 */
function useSidewaysWheel() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !window.matchMedia("(pointer: fine)").matches) return;
      const before = el.scrollLeft;
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : parseFloat(getComputedStyle(el).lineHeight) || 1;
      // Hebrew: the row runs to the left.
      el.scrollLeft += e.deltaY * unit * (getComputedStyle(el).direction === "rtl" ? -1 : 1);
      if (el.scrollLeft !== before) e.preventDefault();
    };
    // Not React's onWheel: that one may not hold the page still.
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  return box;
}

function Status({
  booking,
  first,
  now,
  settings,
}: {
  booking: Extract<PublicBooking, { state: "waiting" | "confirmed" }>;
  first: string;
  now: string;
  settings: PublicBookingSettings;
}) {
  const T = useT().bookingPublic;
  const { timeZone, formatLocale } = settings;
  const { appointment } = booking;
  const confirmed = booking.state === "confirmed";

  return (
    <section className="flex flex-col gap-4" aria-label={confirmed ? T.confirmedLabel : T.waitingLabel}>
      <Card className="flex flex-col items-start gap-2 p-4 lg:rounded-none lg:p-0 lg:shadow-none">
        <Pill tone={confirmed ? "blue" : "grey"}>{confirmed ? T.confirmedLabel : T.waitingLabel}</Pill>
        <p className="text-headline text-ink">{formatVisit(appointment.start, appointment.end, now, timeZone, formatLocale)}</p>
        <p role="status" className="text-body text-ink-2">{confirmed ? T.confirmed : T.waiting(first)}</p>
      </Card>
      <p className="px-4 text-subhead text-ink-2 lg:px-0">{T.contact(first)}</p>
    </section>
  );
}
