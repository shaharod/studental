import "server-only";
import { appConfig } from "@/config/app.config";
import type { CalendarSettings } from "@/lib/calendar/types";
import { offlineSettings } from "@/server/offline/settings";

/** The part of the central config the calendar screen needs, sent to the browser. */
export function calendarSettings(): CalendarSettings {
  const { calendar, appointment, patients, i18n, home, booking, schedule, inbox } = appConfig;
  return {
    schedule: { ...schedule },
    inbox: { ...inbox },
    offline: offlineSettings(),
    timeZone: calendar.timeZone,
    locale: i18n.defaultLocale,
    formatLocale: i18n.formatLocale[i18n.defaultLocale],
    weekStart: calendar.weekStart,
    workingDays: calendar.workingDays,
    dayStart: calendar.dayStart,
    dayEnd: calendar.dayEnd,
    openAt: calendar.openAt,
    minGridHeightPx: calendar.minGridHeightPx,
    scrollbarHideMs: calendar.scrollbarHideMs,
    gridMin: appointment.gridMin,
    newItemDurationMin: appointment.newItemDurationMin,
    minDurationMin: appointment.minDurationMin,
    maxDurationMin: appointment.maxDurationMin,
    titleMaxLength: appointment.titleMaxLength,
    nameCheckMinLetters: patients.nameCheckMinLetters,
    lookAlike: patients.lookAlike,
    longPressMs: calendar.longPressMs,
    wheelQuietMs: calendar.wheelQuietMs,
    partnerCheckDelayMs: calendar.partnerCheckDelayMs,
    refreshSec: calendar.refreshSec,
    freshSec: calendar.freshSec,
    rowMin: calendar.rowMin,
    axisPx: calendar.axisPx,
    clockTickSec: home.clockTickSec,
    localDbName: patients.localDbName,
    backupFilePrefix: patients.backupFilePrefix,
    exportFilePrefix: patients.exportFilePrefix,
    recoverySheetFilePrefix: patients.recoverySheetFilePrefix,
    backupFileOn: patients.backupFileOn,
    patientSync: patients.sync,
    booking: {
      defaultDurationMin: appointment.defaultDurationMin,
      maxRangeDays: booking.maxRangeDays,
      pastKeepDays: booking.pastKeepDays,
      minNoticeHours: booking.minNoticeHours,
      addressMaxLength: booking.addressMaxLength,
      noteMaxLength: booking.noteMaxLength,
      whatsappUrl: booking.whatsappUrl,
      phoneCountryCode: booking.phoneCountryCode,
    },
  };
}
