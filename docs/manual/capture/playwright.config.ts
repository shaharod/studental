import { defineConfig, devices } from "@playwright/test";
import { TEST_INSTALLED_UA_MARK } from "../../../src/config/app.config";

// Screenshots for the user manual (docs/manual). A story told by two made-up students on iPhones,
// against a production build of the app on its own port (so a dev server on :3000 is untouched):
//   npx next build && STUDENTAL_INSTALLED_UA_MARK=StudentalInstalled npx next start -p 3100   (then)   npm run manual:shots
// The files run in order (01-, 02-, …): each one goes on from where the one before stopped.
const port = Number(process.env.MANUAL_PORT ?? 3100);
export default defineConfig({
  testDir: ".",
  testMatch: /\d\d-.*\.spec\.ts$/,
  timeout: 120_000,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    ...devices["iPhone 13"], // 390 × 844 and an iPhone's browser name, like the phone in the pictures
    userAgent: `${devices["iPhone 13"].userAgent} ${TEST_INSTALLED_UA_MARK}`, // counts as the installed app (a phone browser shows codes only)
    // Chromium, not WebKit: WebKit follows the app's "upgrade-insecure-requests" on a plain-http
    // local server and loads no styles or scripts.
    browserName: "chromium",
    deviceScaleFactor: 2, // sharp enough in print, half the file size of 3
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
