/**
 * Every user-visible text of "Add to Calendar", in one place (for the Hebrew translation).
 */
export const ADD_TO_CALENDAR_TEXT = {
  /** The button's label (aria-label + tooltip when it shows as an icon). */
  button: "Add to Calendar",
  /** The event's title in the user's calendar: procedure + patient code, never a name. */
  eventTitle: (procedure: string, code: string | null) => (procedure && code ? `${procedure} · ${code}` : procedure || (code ?? "")),
} as const;
