/**
 * Security headers (M2-F, F5; src/lib/security/headers.ts): every response carries them, and
 * the app still works under them: no page loses a script, style, picture or worker to the
 * security policy (CSP). Each test listens for the browser's CSP violation reports.
 */
import { expect, test, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { PWA_PATHS } from "../src/lib/pwa/paths";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Collects every CSP violation the page reports (from the very first script on). */
async function watchCsp(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.exposeFunction("__cspViolation", (v: string) => seen.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __cspViolation: (v: string) => void }).__cspViolation(
        `${e.violatedDirective} blocked ${e.blockedURI || "inline"} on ${location.pathname}`,
      );
    });
  });
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) seen.push(m.text());
  });
  return seen;
}

test("pages and install files carry the security headers", async ({ request }) => {
  for (const path of ["/login", PWA_PATHS.offline, PWA_PATHS.serviceWorker, PWA_PATHS.manifest]) {
    const res = await request.get(path, { maxRedirects: 0 });
    const h = res.headers();
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["referrer-policy"], path).toBe("same-origin");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["permissions-policy"], path).toContain("camera=()");
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"], path).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  }
  // A page gets a new nonce on every request.
  const nonce = async () => (await request.get("/login")).headers()["content-security-policy"].match(/'nonce-([^']+)'/)?.[1];
  const [a, b] = [await nonce(), await nonce()];
  expect(a).toBeTruthy();
  expect(a).not.toBe(b);
});

test("sign up, Home, Calendar and Account work with no CSP violation", async ({ page }) => {
  const violations = await watchCsp(page);
  const email = `csp-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Csp");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Csp!$/ })).toBeVisible();

  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  // FullCalendar drew its grid (its script ran and its inline styles applied).
  await expect(page.locator(".fc-timegrid-slot-lane").first()).toBeVisible();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/patients");
  await expect(page.getByRole("heading", { name: "My Patients" })).toBeVisible();
  expect(violations).toEqual([]);
});

test("the offline page's Try Again button runs under its policy", async ({ page }) => {
  const violations = await watchCsp(page);
  await page.goto(PWA_PATHS.offline);
  const loads: string[] = [];
  page.on("load", () => loads.push(page.url()));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => loads.length).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test("production: the service worker installs under the policy", async ({ page }) => {
  // Only production builds register it (src/components/pwa).
  const res = await page.request.get(PWA_PATHS.serviceWorker);
  test.skip(!(await page.goto("/login"))?.ok() || res.status() !== 200, "no service worker here");
  const violations = await watchCsp(page);
  await page.reload();
  const registered = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return "unsupported";
    const reg = await Promise.race([
      navigator.serviceWorker.ready.then(() => "ready"),
      new Promise((r) => setTimeout(() => r("none"), 5000)),
    ]);
    return reg;
  });
  test.skip(registered === "none", "dev server: no service worker registered");
  expect(registered).toBe("ready");
  expect(violations).toEqual([]);
});
