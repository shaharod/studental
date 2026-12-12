/** Pages inside the app (after login). */
export const APP_ROUTES = {
  calendar: "/",
  patients: "/patients",
  account: "/account",
} as const;

/** One of my patients' page, by code. */
export function patientRoute(code: string): string {
  return `${APP_ROUTES.patients}/${encodeURIComponent(code)}`;
}
