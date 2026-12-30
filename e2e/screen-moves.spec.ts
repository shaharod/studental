/**
 * Changes of screen (redesign 2): every one fades (it doesn't load the page anew), in English and in Hebrew,
 * also the Inbox, Account Settings, its screens and the browser's own Back; with Reduce Motion nothing does.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { APP_ROUTES } from "../src/lib/app-routes";
import { CONSENT_FIELD } from "../src/lib/auth/account-constants";
import { getMessages } from "../src/lib/i18n/messages";
import { rand, visitorIp } from "./booking-link-setup";

const { tabFadeMs } = appConfig.nav;
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

/** What each change did: how long its new parts took, and where the box they are drawn in starts. */
type Seen = { ms: number[]; boxLeft: string; boxRight: string };

async function start(browser: Browser, lang: "en" | "he", reducedMotion: "reduce" | "no-preference" = "no-preference"): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: lang === "he" ? "he-IL" : "en-GB",
    reducedMotion,
    extraHTTPHeaders: { "accept-language": lang, "x-forwarded-for": visitorIp() },
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const seen: Seen[] = [];
    Object.assign(window, { seen });
    const real = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const t = real(update);
      void t.ready.then(() => {
        const box = getComputedStyle(document.documentElement, "::view-transition");
        const one: Seen = { ms: [], boxLeft: box.left, boxRight: box.right };
        for (const a of document.getAnimations() as CSSAnimation[]) {
          const part = (a.effect as KeyframeEffect).pseudoElement ?? "";
          if (!part.startsWith("::view-transition-new")) continue;
          one.ms.push(Number(a.effect!.getTiming().duration));
        }
        seen.push(one);
      }, () => {});
      return t;
    };
  });
  await page.goto("/signup");
  await page.locator('input[name="firstName"]').fill("Meredith");
  await page.locator('input[name="lastName"]').fill("Grey");
  await page.locator('input[name="email"]').fill(`moves-${Date.now()}-${rand()}@test.local`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator(`input[name="${CONSENT_FIELD}"]`).check();
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname === APP_ROUTES.home);
  await page.goto(APP_ROUTES.patients); // past the welcome window
  await page.waitForLoadState("networkidle");
  return page;
}

async function step(page: Page, tap: () => Promise<unknown>, path: string): Promise<Seen> {
  await page.evaluate(() => void ((window as unknown as { seen: Seen[] }).seen.length = 0));
  await tap();
  await page.waitForURL((u) => u.pathname === path);
  const read = () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
  await expect.poll(async () => (await read()).length).toBeGreaterThan(0);
  await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"));
  return (await read())[0];
}

for (const lang of ["en", "he"] as const) {
  test(`${lang}: every change of screen fades; the page never loads anew`, async ({ browser }) => {
    const T = getMessages(lang, null);
    const page = await start(browser, lang);
    let loads = 0;
    page.on("request", (r) => (loads += r.isNavigationRequest() ? 1 : 0));
    const expectFade = (s: Seen) => {
      expect(s.ms).toContain(tabFadeMs);
      // Drawn where it stands, in Hebrew too: the box (0 wide, React) starts at the left edge.
      expect(s.boxLeft).toBe("0px");
      expect(s.boxRight).not.toBe("0px");
    };

    expectFade(await step(page, () => page.getByRole("link", { name: T.nav.tabs.calendar, exact: true }).click(), APP_ROUTES.calendar));
    expectFade(await step(page, () => page.locator(`a[href^="${APP_ROUTES.inbox}"]:visible`).click(), APP_ROUTES.inbox));
    expectFade(await step(page, () => page.locator(`main a[href="${APP_ROUTES.calendar}"]:visible`).click(), APP_ROUTES.calendar));
    await page.getByRole("button", { name: T.nav.account }).click();
    expectFade(await step(page, () => page.locator(`[role=menu] a[href^="${APP_ROUTES.account}"]`).click(), APP_ROUTES.account));
    expectFade(await step(page, () => page.locator(`main a[href^="${APP_ROUTES.accountDevices}"]:visible`).click(), APP_ROUTES.accountDevices));
    expectFade(await step(page, () => page.locator(`main a[href^="${APP_ROUTES.account}"]:visible`).first().click(), APP_ROUTES.account));
    // The browser's own Back: what arrives fades in by itself.
    await page.evaluate(() => document.addEventListener("animationstart", (e) => e.animationName === "sd-arrive" && document.body.setAttribute("data-arrived", "")));
    await page.goBack();
    await expect(page.locator("body[data-arrived]")).toBeAttached();
    await expect(page.locator(".sd-arrive")).toHaveCount(0);
    expect(loads).toBe(0);
    await page.context().close();
  });
}

test("Reduce Motion: the screen changes at once", async ({ browser }) => {
  const page = await start(browser, "en", "reduce");
  const s = await step(page, () => page.locator(`a[href^="${APP_ROUTES.inbox}"]:visible`).click(), APP_ROUTES.inbox);
  expect(s.ms).toEqual([]);
  await page.context().close();
});
