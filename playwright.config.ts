import { defineConfig, devices } from "@playwright/test";
import { TEST_INSTALLED_UA_MARK } from "./src/config/app.config";

// End-to-end tests: a real browser clicks through the app running locally.
// Needs the local database running (npx supabase start).
// The test phone counts as the INSTALLED app (a phone browser shows codes only; phone-browser.spec.ts tests that):
// start a production build with STUDENTAL_INSTALLED_UA_MARK=StudentalInstalled (next dev has it by itself).
// E2E_PORT: run against another port (parallel sessions each use their own; default 3000).
const port = Number(process.env.E2E_PORT ?? 3000);
const phone = devices["Pixel 7"];
export default defineConfig({
  testDir: "e2e",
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
