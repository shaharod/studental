"use client";
/**
 * The patient's booking page (/b/<code>). The patient never logs in and never types anything:
 * they pick a day, then a time, confirm, and tap Request. After that the page shows only the
 * state: Waiting → Confirmed (with Add to My Calendar), or "no longer active".
 *
 * PRIVACY: `booking` holds the owner's name, the length, address, note and times only.
 */
import { useState, useTransition } from "react";
import { requestBookingAction } from "@/app/b/[token]/actions";
import type { BookingWindow, PublicBooking } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import { buildIcs, icsFileName } from "@/lib/booking/ics";
import type { TurnstileWidgetProps } from "@/lib/security/turnstile-widget";
import { aboutLength, firstName, formatHours, groupByDay } from "./format";
import { BOOKING_TEXT as T, REQUEST_FAILED } from "./messages";
import { TurnstileSlot } from "./turnstile-slot";

export type PublicBookingSettings = { timeZone: string; formatLocale: string };

/** `widget`: the human check (Turnstile), or null when it is off. */
type Props = { token: string; booking: PublicBooking; now: string; settings: PublicBookingSettings; widget: TurnstileWidgetProps | null };

export function BookingView({ token, booking, now, settings, widget }: Props) {
  if (booking.state === "inactive") {
    return (
      <>
        <h1 className="text-2xl font-semibold">{T.titleNoName}</h1>
        <p className="text-zinc-700 dark:text-zinc-300">{T.inactive(booking.ownerName ? firstName(booking.ownerName) : null)}</p>
      </>
    );
  }

  const first = firstName(booking.ownerName);
  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">{T.title(booking.ownerName)}</h1>
        <dl className="flex flex-col gap-1 text-zinc-700 dark:text-zinc-300">
          <div>
            <dt className="sr-only">Length</dt>
            <dd>{aboutLength(booking.durationMin)}</dd>
          </div>
          {booking.address && (
            <div>
              <dt className="sr-only">Address</dt>
              <dd className="break-words">{booking.address}</dd>
            </div>
          )}
          {booking.note && (
            <div>
              <dt className="sr-only">Note</dt>
              <dd className="break-words whitespace-pre-line text-zinc-600 italic dark:text-zinc-400">{booking.note}</dd>
            </div>
          )}
        </dl>
      </header>

      {booking.state === "choose" ? (
        <ChooseTime token={token} windows={booking.windows} first={first} now={now} settings={settings} widget={widget} />
      ) : (
        <Status booking={booking} first={first} now={now} settings={settings} />
      )}
    </>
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

  if (days.length === 0) return <p className="text-zinc-700 dark:text-zinc-300">{T.noTimes(first)}</p>;

  if (picked) {
    const when = formatVisit(picked.start, picked.end, now, timeZone, formatLocale);
    // With the human check on, Request waits until the check has passed.
    const humanChecked = !widget || turnstileToken !== null;
    const request = () =>
      startTransition(async () => {
        const result = await requestBookingAction(token, picked.start, turnstileToken);
        if (result.ok) return; // the page reloads into Waiting
        setMessage(REQUEST_FAILED[result.reason]);
        setTurnstileToken(null);
        setTries((n) => n + 1);
        if (result.reason === "taken") setPicked(null);
      });
    return (
      <section className="flex flex-col gap-4" aria-label="Confirm">
        <p className="text-lg font-medium">{T.confirm(when)}</p>
        {widget && <TurnstileSlot key={tries} widget={widget} onToken={setTurnstileToken} />}
        <Failure message={message} />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => {
              setPicked(null);
              setMessage(undefined);
            }}
            disabled={pending}
            className="flex-1 rounded-lg border border-zinc-300 px-4 py-3 font-medium disabled:opacity-50 dark:border-zinc-700"
          >
            {T.back}
          </button>
          <button
            type="button"
            onClick={request}
            disabled={pending || !humanChecked}
            className="flex-1 rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {pending ? "…" : T.request}
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Failure message={message} />
      {days.length > 1 && (
        <section className="flex flex-col gap-2" aria-labelledby="booking-days">
          <h2 id="booking-days" className="font-semibold">{T.chooseDay}</h2>
          <div className="grid grid-cols-3 gap-2">
            {days.map((d) => {
              const on = d.date === day?.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setDayChoice(d.date);
                    setMessage(undefined);
                  }}
                  className={`rounded-lg border px-2 py-3 text-sm font-medium ${
                    on
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-300 dark:border-zinc-700"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {day && (
        <section className="flex flex-col gap-2" aria-labelledby="booking-times">
          <h2 id="booking-times" className="font-semibold">
            {T.chooseTime}
            {days.length === 1 && <span className="font-normal text-zinc-500 dark:text-zinc-400"> · {day.label}</span>}
          </h2>
          <ul className="flex flex-col gap-2">
            {day.windows.map((w) => (
              <li key={w.start}>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(w);
                    setMessage(undefined);
                  }}
                  className="w-full rounded-lg border border-zinc-300 px-4 py-3 text-start text-base font-medium tabular-nums dark:border-zinc-700"
                >
                  {formatHours(w, timeZone)}
                </button>
              </li>
            ))}
          </ul>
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
      <div className="flex flex-col gap-2 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700">
        <span
          className={`self-start rounded-full px-2 py-0.5 text-xs font-semibold ${
            confirmed
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "border border-dashed border-zinc-500 text-zinc-700 dark:text-zinc-300"
          }`}
        >
          {confirmed ? T.confirmedLabel : T.waitingLabel}
        </span>
        <p className="text-lg font-medium">{formatVisit(appointment.start, appointment.end, now, timeZone, formatLocale)}</p>
        <p role="status" className="text-zinc-700 dark:text-zinc-300">{confirmed ? T.confirmed : T.waiting(first)}</p>
      </div>
      {confirmed && (
        <button
          type="button"
          onClick={addToCalendar}
          className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          {T.addToCalendar}
        </button>
      )}
      <p className="text-sm text-zinc-500 dark:text-zinc-400">{T.contact(first)}</p>
    </section>
  );
}

function Failure({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
      {message}
    </p>
  );
}
