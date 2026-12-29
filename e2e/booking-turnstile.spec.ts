/**
 * The Turnstile human check on the public booking page, end to end with Cloudflare's public
 * TEST keys (never real ones). Runs only against a server started with Turnstile on, e.g.:
 *
 *   STUDENTAL_TURNSTILE_ON=true NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA \
 *   TURNSTILE_SECRET_KEY=<test secret> npx next build && … next start -p 3104
 *
 * Test secrets (Cloudflare docs): 1x0000000000000000000000000000000AA always passes,
 * 2x0000000000000000000000000000000AA always fails. Set E2E_TURNSTILE_EXPECT=pass|fail to say
 * which one the server has. Without it the test skips.
 */
import { expect, test, type Page } from "@playwright/test";
import { bookingRoute } from "../src/lib/app-routes";
import { en as BOOKING_PUBLIC } from "../src/lib/i18n/messages/bookingPublic";
import { makeOpenLink, visitorIp } from "./booking-link-setup";

const expectResult = process.env.E2E_TURNSTILE_EXPECT as "pass" | "fail" | undefined;
test.skip(!expectResult, "needs a server with Turnstile on (E2E_TURNSTILE_EXPECT=pass|fail)");
test.use({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });

async function watchCsp(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.exposeFunction("__cspViolation", (v: string) => seen.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __cspViolation: (v: string) => void }).__cspViolation(
        `${e.violatedDirective} blocked ${e.blockedURI || "inline"} (${e.sourceFile}:${e.lineNumber})`,
      );
    });
  });
  return seen;
}

test("Request waits for the human check, then the server checks it with Cloudflare", async ({ page }) => {
  const violations = await watchCsp(page);
  await page.goto(bookingRoute(await makeOpenLink()));
  await page.getByRole("button", { name: /\d{1,2}:\d{2}/ }).first().click();
  const request = page.getByRole("button", { name: "Request", exact: true });
  // The widget loads (its script carries the page's nonce; it draws in a closed shadow root, so
  // the test can't see inside) and gives a token: Request unlocks.
  await expect(request).toBeEnabled({ timeout: 15_000 });
  await request.click();
  if (expectResult === "pass") {
    await expect(page.getByText("Request sent.", { exact: false })).toBeVisible();
  } else {
    await expect(page.getByText(BOOKING_PUBLIC.failed.not_human)).toBeVisible();
  }
  // Only Cloudflare's own frame may complain inside itself; our page reports nothing.
  expect(violations).toEqual([]);
});
