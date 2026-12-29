/**
 * Every user-visible text of "Add to Calendar" (English). The texts live in the catalog (area
 * `calendar`: addToCalendar, eventTitle); screens use `t.calendar`. Kept for old callers.
 */
import { en } from "@/lib/i18n/messages/calendar";

export const ADD_TO_CALENDAR_TEXT = {
  button: en.addToCalendar,
  eventTitle: en.eventTitle,
} as const;
