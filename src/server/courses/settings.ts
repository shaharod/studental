import "server-only";
import { DateTime } from "luxon";
import { appConfig } from "@/config/app.config";
import type { CoursesSettings } from "@/lib/courses/types";

/** The part of the central config the Courses screens need, sent to the browser. */
export function coursesSettings(): CoursesSettings {
  const { courses, appointment, calendar, i18n } = appConfig;
  return {
    nameMaxLength: courses.nameMaxLength,
    procedureMaxLength: appointment.titleMaxLength,
    maxRequiredCount: courses.maxRequiredCount,
    doneAtPercent: courses.doneAtPercent,
    requirementColors: courses.requirementColors,
    today: DateTime.now().setZone(calendar.timeZone).toISODate()!,
    formatLocale: i18n.formatLocale[i18n.defaultLocale],
    timeZone: calendar.timeZone,
  };
}
