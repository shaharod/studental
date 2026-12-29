/** "Good morning" / "afternoon" / "evening" / "night", from the local hour and the configured boundaries. */
export type GreetingHours = { morning: number; afternoon: number; evening: number; night: number };

export type GreetingWords = { morning: string; afternoon: string; evening: string; night: string };

const ENGLISH: GreetingWords = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening", night: "Good night" };

/** Pass `t.home.greeting` for the user's language (English when left out). */
export function greetingFor(hour: number, h: GreetingHours, words: GreetingWords = ENGLISH): string {
  if (hour >= h.morning && hour < h.afternoon) return words.morning;
  if (hour >= h.afternoon && hour < h.evening) return words.afternoon;
  if (hour >= h.evening && hour < h.night) return words.evening;
  return words.night;
}

/** "Addison Forbes Montgomery" -> "Addison". */
export function firstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? "";
}

/** The letters in the account circle: "Meredith Grey" -> "MG", "Cher" -> "C", none -> "". */
export function initials(name: string | null | undefined): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length === 0) return "";
  const first = Array.from(words[0])[0] ?? "";
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? "") : "";
  return (first + last).toUpperCase();
}
