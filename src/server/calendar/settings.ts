import "server-only";
import { appConfig } from "@/config/app.config";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { Locale } from "@/lib/i18n/types";
import type { DeviceKeySettings } from "@/components/devices/device-key";
import { offlineSettings } from "@/server/offline/settings";

/** The part of the central config the calendar screen needs, sent to the browser.
 *  `locale` = the viewer's language (pages: `await getLocale()`); dates and the calendar's direction follow it. */
export function calendarSettings(locale: Locale = appConfig.i18n.defaultLocale): CalendarSettings {
  const { calendar, appointment, patients, i18n, home, booking, schedule, inbox } = appConfig;
  return {
    schedule: { ...schedule },
    inbox: { ...inbox },
    offline: offlineSettings(),
    timeZone: calendar.timeZone,
    addToCalendar: { ...calendar.addToCalendar },
    locale,
    formatLocale: i18n.formatLocale[locale],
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
    phoneWeekNameOnly: calendar.phoneWeekNameOnly,
    wheelQuietMs: calendar.wheelQuietMs,
    partnerCheckDelayMs: calendar.partnerCheckDelayMs,
    refreshSec: calendar.refreshSec,
    freshSec: calendar.freshSec,
    rowMin: calendar.rowMin,
    axisPx: calendar.axisPx,
    axisWidePx: calendar.axisWidePx,
    glassHours: calendar.glassHours,
    clockTickSec: home.clockTickSec,
    namesOn: patients.namesOn,
    localDbName: patients.localDbName,
    backupFilePrefix: patients.backupFilePrefix,
    exportFilePrefix: patients.exportFilePrefix,
    backupFileOn: patients.backupFileOn && patients.namesOn,
    appName: appConfig.pwa.shortName,
    devices: {
      codeChars: appConfig.devices.codeChars,
      codeGroup: appConfig.devices.codeGroup,
      codeAlphabet: appConfig.devices.codeAlphabet,
      approvalCheckSec: appConfig.devices.approvalCheckSec,
      requestMin: appConfig.devices.requestMin,
      nameMaxLength: appConfig.devices.nameMaxLength,
      secretBytes: appConfig.devices.secretBytes,
      codeIterations: appConfig.devices.codeIterations,
      pendingSlackSec: appConfig.devices.pendingSlackSec,
      checkTimeoutMs: appConfig.devices.checkTimeoutMs,
      candidatesKept: appConfig.devices.candidatesKept,
    },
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

/** What the device-key provider needs (Revision 4), sent to the browser. */
export function deviceKeySettings(): DeviceKeySettings {
  return {
    devices: calendarSettings().devices,
    keyDbName: appConfig.devices.localDbName,
    namesOn: appConfig.patients.namesOn,
    patientsDbName: appConfig.patients.localDbName,
    wipeWaitMs: appConfig.patients.wipeWaitMs,
    recheckSec: appConfig.calendar.refreshSec,
    installedUaMark: appConfig.pwa.installedUaMark,
    appName: appConfig.pwa.shortName,
    backupFileOn: appConfig.patients.backupFileOn && appConfig.patients.namesOn,
  };
}
