import "server-only";
import { appConfig } from "@/config/app.config";
import type { OfflineSettings } from "@/lib/offline/types";

/** Config offline.* (+ the calendar's time zone and week start) sent to the browser. */
export function offlineSettings(): OfflineSettings {
  const { offline, calendar } = appConfig;
  return { ...offline, timeZone: calendar.timeZone, weekStart: calendar.weekStart };
}
