/** "Good morning" / "afternoon" / "evening" / "night", from the local hour and the configured boundaries. */
export type GreetingHours = { morning: number; afternoon: number; evening: number; night: number };

export function greetingFor(hour: number, h: GreetingHours): string {
  if (hour >= h.morning && hour < h.afternoon) return "Good morning";
  if (hour >= h.afternoon && hour < h.evening) return "Good afternoon";
  if (hour >= h.evening && hour < h.night) return "Good evening";
  return "Good night";
}
