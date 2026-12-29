/**
 * Chapter 1 (start.offline): no internet. Meredith's phone saves its copy while online, then goes
 * offline: Home with the "Offline, last updated …" bar, and a course page whose buttons say
 * "Needs internet"; then a procedure logged offline waits ("1 change waiting to send") and is sent
 * when back online. Needs the production build (the offline helper doesn't run on the dev server).
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../../../src/config/app.config";
import { MEREDITH, T, greeting, like, phone, rx, shot, tab } from "./helpers";

test("using the app without internet", async ({ browser }) => {
  const { context, page } = await phone(browser, MEREDITH);
  await page.goto("/");
  await expect(greeting(page)).toBeVisible();

  // Online: the app saves its copy (the main pages and every course page) in the background.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const savedCoursePages = () =>
    page.evaluate(async (prefix) => {
      let n = 0;
      for (const name of await caches.keys()) {
        if (!name.startsWith(prefix)) continue;
        for (const req of await (await caches.open(name)).keys()) if (new URL(req.url).pathname.startsWith("/courses/")) n++;
      }
      return n;
    }, appConfig.offline.pageCachePrefix);
  await expect.poll(savedCoursePages, { timeout: 60_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(3000); // the rest of the pages, one at a time

  await context.setOffline(true);
  await page.reload();
  const bar = page.locator("p[role=status]", { hasText: new RegExp(`^${rx(T.offline.offline)}`) });
  await expect(bar).toBeVisible();
  await shot(page, "offline-home", bar);

  await tab(page, "courses");
  await page.locator("main a[href^='/courses/']").first().click();
  const needs = page.getByRole("main").getByTitle(T.offline.needsInternetFor(T.courses.addRequirementButton)).first();
  await expect(needs).toBeVisible();
  await shot(page, "offline-needs-internet", needs);

  // A change that waits (O2): log a procedure offline; the bar counts it until it's sent.
  await page.getByRole("main").getByRole("button", { name: like(T.courses.logProcedure("§")) }).first().click();
  const log = page.getByRole("dialog", { name: T.courses.logTitle });
  await log.getByRole("button", { name: new RegExp(`^${rx(T.courses.log)}`) }).last().click();
  await expect(page.locator("p[role=status]", { hasText: T.offline.savedWillSend })).toBeVisible();
  const waiting = page.locator("p[role=status]", { hasText: T.offline.waitingToSend(1) });
  await expect(waiting).toBeVisible();
  await shot(page, "offline-waiting", waiting);

  // Back online: it is sent by itself and the count goes away.
  await context.setOffline(false);
  await expect(waiting).toBeHidden({ timeout: 60_000 });
  await context.close();
});
