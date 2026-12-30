/** Which part of the day it is, from the local hour and the configured boundaries (the greeting and its drawing). */
export type GreetingHours = { morning: number; afternoon: number; evening: number; night: number };
export type DayPart = keyof GreetingHours;

export function dayPart(hour: number, h: GreetingHours): DayPart {
  if (hour >= h.morning && hour < h.afternoon) return "morning";
  if (hour >= h.afternoon && hour < h.evening) return "afternoon";
  if (hour >= h.evening && hour < h.night) return "evening";
  return "night";
}

/** The hour (0 to 23) at a moment, in a time zone. */
export function hourIn(at: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(at));
}

/** The letters in the account circle: "Meredith Grey" -> "MG", "Cher" -> "C", none -> "". */
export function initials(name: string | null | undefined): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length === 0) return "";
  const first = Array.from(words[0])[0] ?? "";
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? "") : "";
  return (first + last).toUpperCase();
}
