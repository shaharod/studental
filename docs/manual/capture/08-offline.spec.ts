/**
 * Chapter 1 (start.offline): no internet. Meredith's phone saves its copy while online, then goes
 * offline: Home with the "Offline, last updated …" bar, and a course page whose buttons say
 * "Needs internet". Needs the production build (the offline helper doesn't run on the dev server).
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../../../src/config/app.config";
import { MEREDITH, phone, shot, tab } from "./helpers";

test("using the app without internet", async ({ browser }) => {
  const { context, page } = await phone(browser, MEREDITH);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /, Meredith!$/ })).toBeVisible();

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
  const bar = page.locator("p[role=status]", { hasText: /^Offline/ });
  await expect(bar).toBeVisible();
  await shot(page, "offline-home", bar);

  await tab(page, "Courses");
  await page.locator("main a[href^='/courses/']").first().click();
  const needs = page.locator("main button[title*='Add Requirement'][title*='Needs internet']").first();
  await expect(needs).toBeVisible();
  await shot(page, "offline-needs-internet", needs);

  await context.setOffline(false);
  await context.close();
});
