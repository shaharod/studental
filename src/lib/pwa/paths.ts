/**
 * Addresses of the installable-app (PWA) files. They must open WITHOUT a login,
 * because phones fetch them on their own (to install, or when offline).
 * src/proxy.ts skips them; a test checks that.
 */
export const PWA_PATHS = {
  manifest: "/manifest.webmanifest",
  serviceWorker: "/sw.js",
  /** Shown when the app is opened with no internet. */
  offline: "/pwa/offline",
  /** Offline, an app page with no saved copy: "Not Saved on This Device Yet" (+ its Back script). */
  notSaved: "/pwa/not-saved",
  notSavedScript: "/pwa/not-saved.js",
  /** "Is the server there?" (204, no data), checked by the offline connection state. */
  ping: "/pwa/ping",
  /** App icons: /pwa/icon/192, /pwa/icon/512, /pwa/icon/maskable-512, /pwa/icon/apple. */
  iconBase: "/pwa/icon",
} as const;

export type IconName = string; // "192", "maskable-512", "apple"

export function iconPath(name: IconName): string {
  return `${PWA_PATHS.iconBase}/${name}`;
}

/** Every icon we serve, with its pixel size and whether it is "maskable" (Android crops it to a circle or other shape). */
export function iconList(sizes: number[], appleSize: number): { name: string; size: number; maskable: boolean }[] {
  return [
    ...sizes.map((size) => ({ name: String(size), size, maskable: false })),
    ...sizes.map((size) => ({ name: `maskable-${size}`, size, maskable: true })),
    { name: "apple", size: appleSize, maskable: false },
  ];
}
