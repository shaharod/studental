import "server-only";
import { appConfig } from "@/config/app.config";
import type { CalendarSettings } from "@/lib/calendar/types";

/** The part of the central config the calendar screen needs, sent to the browser. */
export function calendarSettings(): CalendarSettings {
  const { calendar, appointment, patients, i18n } = appConfig;
  return {
    timeZone: calendar.timeZone,
    locale: i18n.defaultLocale,
    weekStart: calendar.weekStart,
    dayStart: calendar.dayStart,
    dayEnd: calendar.dayEnd,
    gridMin: appointment.gridMin,
    defaultDurationMin: appointment.defaultDurationMin,
    minDurationMin: appointment.minDurationMin,
    maxDurationMin: appointment.maxDurationMin,
    dayViewBelowPx: calendar.dayViewBelowPx,
    longPressMs: calendar.longPressMs,
    refreshSec: calendar.refreshSec,
    localDbName: patients.localDbName,
    backupFilePrefix: patients.backupFilePrefix,
  };
}
