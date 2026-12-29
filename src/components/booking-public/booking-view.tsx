"use client";
/**
 * The patient's booking page (/b/<code>). The patient never logs in and never types anything:
 * they pick a day, then a time, confirm, and tap Request. After that the page shows only the
 * state: Waiting → Confirmed (with Add to My Calendar), or "no longer active".
 *
 * PRIVACY: `booking` holds the owner's name, the length, address, note and times only.
 */
import { useState, useTransition, type ReactNode } from "react";
import { requestBookingAction } from "@/app/b/[token]/actions";
import { Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { FormError } from "@/components/ui/form";
import type { BookingWindow, PublicBooking } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import { buildIcs, icsFileName } from "@/lib/booking/ics";
import type { TurnstileWidgetProps } from "@/lib/security/turnstile-widget";
import { firstName, formatHours, groupByDay } from "./format";
import { useT } from "@/lib/i18n/client";
import { TurnstileSlot } from "./turnstile-slot";
import { FitLine } from "@/components/ui/fit-line";

export type PublicBookingSettings = { timeZone: string; formatLocale: string };

/** `widget`: the human check (Turnstile), or null when it is off. */
type Props = { token: string; booking: PublicBooking; now: string; settings: PublicBookingSettings; widget: TurnstileWidgetProps | null };

export function BookingView({ token, booking, now, settings, widget }: Props) {
  const T = useT().bookingPublic;
  if (booking.state === "inactive") {
    return (
      <>
        <FitLine className="text-title text-ink">{T.titleNoName}</FitLine>
        <Card className="p-4">
          <p className="text-body text-ink">{T.inactive(booking.ownerName ? firstName(booking.ownerName) : null)}</p>
        </Card>
      </>
    );
  }

  const first = firstName(booking.ownerName);
  return (
    <>
      <FitLine className="text-title text-ink">{T.title(booking.ownerName)}</FitLine>
      <Card>
        <dl>
          <Detail name={T.length}>{T.aboutLength(booking.durationMin)}</Detail>
          {booking.address && <Detail name={T.address}>{booking.address}</Detail>}
          {booking.note && <Detail name={T.note}>{booking.note}</Detail>}
        </dl>
      </Card>

      {booking.state === "choose" ? (
        <ChooseTime token={token} windows={booking.windows} first={first} now={now} settings={settings} widget={widget} />
      ) : (
        <Status booking={booking} first={first} now={now} settings={settings} />
      )}
    </>
  );
}

/** One line of the details card: a small grey name over its text. */
function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="sd-card-row ps-4">
      <div className="sd-card-row-text py-2.5 pe-4">
        <dt className="text-footnote text-ink-2">{name}</dt>
        <dd className="text-body break-words whitespace-pre-line text-ink">{children}</dd>
      </div>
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
  const [picked, setPicked] = useState<BookingWindow | null>(null);
  const [message, setMessage] = useState<string>();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // A human-check token works once: after each Request that doesn't end the flow, a fresh widget.
  const [tries, setTries] = useState(0);
  const [pending, startTransition] = useTransition();

  // The chosen day, if it still has free windows (after "taken" it may not); one day = chosen already.
  const day = days.find((d) => d.date === dayChoice) ?? (days.length === 1 ? days[0] : undefined);

  if (days.length === 0) {
    return (
      <Card className="p-4">
        <p className="text-body text-ink">{T.noTimes(first)}</p>
      </Card>
    );
  }

  if (picked) {
    const when = formatVisit(picked.start, picked.end, now, timeZone, formatLocale);
    // With the human check on, Request waits until the check has passed.
    const humanChecked = !widget || turnstileToken !== null;
    const request = () =>
      startTransition(async () => {
        const result = await requestBookingAction(token, picked.start, turnstileToken);
        if (result.ok) return; // the page reloads into Waiting
        setMessage(T.failed[result.reason]);
        setTurnstileToken(null);
        setTries((n) => n + 1);
        if (result.reason === "taken") setPicked(null);
      });
    return (
      <Card>
        <section className="flex flex-col gap-4 p-4" aria-label={T.confirmLabel}>
          <p className="text-headline text-ink">{T.confirm(when)}</p>
          {widget && <TurnstileSlot key={tries} widget={widget} onToken={setTurnstileToken} />}
          <FormError message={message} />
          <div className="flex gap-3">
            <Button
              variant="tinted"
              className="flex-1"
              onClick={() => {
                setPicked(null);
                setMessage(undefined);
              }}
              disabled={pending}
            >
              {T.back}
            </Button>
            <Button variant="filled" className="flex-1" onClick={request} disabled={pending || !humanChecked}>
              {pending ? "…" : T.request}
            </Button>
          </div>
        </section>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <FormError message={message} />
      {days.length > 1 && (
        <section aria-labelledby="booking-days">
          <SectionHeader title={<span id="booking-days">{T.chooseDay}</span>} />
          <Card>
            {/* Phone: one line that slides sideways, to the card's edges. Wider screens: seven in a row. */}
            <div className="flex gap-2 overflow-x-auto p-3 [scrollbar-width:none] sm:grid sm:grid-cols-7">
              {days.map((d) => {
                const on = d.date === day?.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    aria-pressed={on}
                    aria-label={d.label}
                    onClick={() => {
                      setDayChoice(d.date);
                      setMessage(undefined);
                    }}
                    className={`sd-press flex w-14 shrink-0 flex-col sm:w-auto items-center rounded-field py-2 ${
                      on ? "bg-accent text-on-accent" : "bg-surface-2 text-ink"
                    }`}
                  >
                    <span className={`text-caption ${on ? "" : "text-ink-2"}`}>{d.weekday}</span>
                    <span className="text-section tabular-nums">{d.dayOfMonth}</span>
                    <span className={`text-caption ${on ? "" : "text-ink-2"}`}>{d.month}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </section>
      )}
      {day && (
        <section aria-labelledby="booking-times">
          <SectionHeader
            title={
              <span id="booking-times">
                {T.chooseTime}
                <span className="text-subhead font-normal text-ink-2"> · {day.label}</span>
              </span>
            }
          />
          <Card>
            <ul className="grid grid-cols-2 gap-2 p-3">
              {day.windows.map((w) => (
                <li key={w.start}>
                  <Button
                    variant="tinted"
                    className="w-full tabular-nums"
                    onClick={() => {
                      setPicked(w);
                      setMessage(undefined);
                    }}
                  >
                    {formatHours(w, timeZone)}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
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

  const addToCalendar = () => {
    const ics = buildIcs({
      start: appointment.start,
      end: appointment.end,
      title: T.calendarTitle(booking.ownerName),
      location: booking.address,
      description: booking.note,
      now: new Date(),
    });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = icsFileName(appointment.start, timeZone);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="flex flex-col gap-4" aria-label={confirmed ? T.confirmedLabel : T.waitingLabel}>
      <Card className="flex flex-col items-start gap-2 p-4">
        <Pill tone={confirmed ? "blue" : "grey"}>{confirmed ? T.confirmedLabel : T.waitingLabel}</Pill>
        <p className="text-headline text-ink">{formatVisit(appointment.start, appointment.end, now, timeZone, formatLocale)}</p>
        <p role="status" className="text-body text-ink-2">{confirmed ? T.confirmed : T.waiting(first)}</p>
      </Card>
      {confirmed && <Button variant="filled" onClick={addToCalendar}>{T.addToCalendar}</Button>}
      <p className="px-4 text-subhead text-ink-2">{T.contact(first)}</p>
    </section>
  );
}
