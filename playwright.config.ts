import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: a real browser clicks through the app running locally.
// Needs the local database running (npx supabase start).
// E2E_PORT: run against another port (parallel sessions each use their own; default 3000).
const port = Number(process.env.E2E_PORT ?? 3000);
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } }, // mobile-first
  ],
  webServer: {
    command: `npm run dev -- -p ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: true,
  },
});
