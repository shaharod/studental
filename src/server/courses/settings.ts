import "server-only";
import { DateTime } from "luxon";
import { appConfig } from "@/config/app.config";
import type { CoursesSettings } from "@/lib/courses/types";
import type { Locale } from "@/lib/i18n/types";

/** The part of the central config the Courses screens need, sent to the browser (`locale`: the viewer's language). */
export function coursesSettings(locale: Locale = appConfig.i18n.defaultLocale): CoursesSettings {
  const { courses, appointment, calendar, i18n } = appConfig;
  return {
    nameMaxLength: courses.nameMaxLength,
    procedureMaxLength: appointment.titleMaxLength,
    maxRequiredCount: courses.maxRequiredCount,
    doneAtPercent: courses.doneAtPercent,
    requirementColors: courses.requirementColors,
    today: DateTime.now().setZone(calendar.timeZone).toISODate()!,
    formatLocale: i18n.formatLocale[locale],
    timeZone: calendar.timeZone,
  };
}
