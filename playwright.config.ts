import { defineConfig, devices } from "@playwright/test";
import { appConfig, TEST_INSTALLED_UA_MARK } from "./src/config/app.config";

// End-to-end tests: a real browser clicks through the app running locally.
// Needs the local database running (npx supabase start).
// The test phone counts as the INSTALLED app (a phone browser shows codes only; phone-browser.spec.ts tests that):
// start a production build with STUDENTAL_INSTALLED_UA_MARK=StudentalInstalled (next dev has it by itself).
// E2E_PORT: run against another port (parallel sessions each use their own; default 3000).
const port = Number(process.env.E2E_PORT ?? 3000);
const phone = devices["Pixel 7"];
// These type or show patient names: they run only with the switch on (config patients.namesOn). For them, set
// STUDENTAL_PATIENT_NAMES_ON=true for the build, the server and this run, and in the local database:
// `STUDENTAL_PATIENT_NAMES_ON=true npm run config:sync-db`, apply app_settings.sql, and afterwards put both back.
const NAMES_SPECS = [
  "account-rights", "add-patient", "add-to-calendar", "anti-scam", "booking-owner", "booking-patient", "calendar",
  "course-review", "devices", "duplicates", "inbox", "offline", "offline-write", "patient-page", "patients-list",
  "patients-sync", "phone-browser", "screen-moves", "start-over",
];
export default defineConfig({
  testDir: "e2e",
  testIgnore: appConfig.patients.namesOn ? [] : NAMES_SPECS.map((name) => `**/${name}.spec.ts`),
  timeout: 120_000,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...phone, userAgent: `${phone.userAgent} ${TEST_INSTALLED_UA_MARK}`, channel: "chromium" } }, // mobile-first; the full Chromium (the small headless one crashes on the app badge)
  ],
  webServer: {
    command: `npm run dev -- -p ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: true,
  },
});
