/**
 * Hebrew + English (HE stage): the language switch, end to end.
 *
 * 1. A Hebrew browser opens sign-up in Hebrew (right-to-left); the new account saves Hebrew (profile +
 *    login metadata, which the Supabase emails read). Account Settings → Language → English turns
 *    the app English (left-to-right) and saves it on the profile.
 * 2. The choice follows the account: Meredith signs up in an English browser, picks עברית, and a
 *    second device (an English browser) logs in: the login code email is English (before the login
 *    only the browser is known), then the app shows itself in Hebrew (the profile's choice).
 * 3. A server answer comes back in the caller's language (a wrong password in Hebrew).
 * 4. A language picked on the login page is the newest choice: the app opens in it after the login and
 *    the account saves it (user, 2026-12-29), even when the account had another language.
 *
 * Fields are found by name and texts come from the catalog, so the test keeps working as the screens
 * get their Hebrew words.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { CONSENT_FIELD } from "../src/lib/auth/account-constants";
import { getMessages } from "../src/lib/i18n/messages";
import { db, rand, visitorIp } from "./booking-link-setup";
import { emailSubjects, enterLoginCode } from "./login-code";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const he = getMessages("he", null);
const en = getMessages("en", null);
const LANGUAGE_PATH = "/account/language";

async function browserIn(browser: Browser, lang: "he" | "en") {
  const context = await browser.newContext({
    locale: lang === "he" ? "he-IL" : "en-GB",
    // Each browser its own address: the wrong passwords below must not lock out other runs.
    extraHTTPHeaders: { "accept-language": lang === "he" ? "he-IL,he;q=0.9" : "en-GB,en;q=0.9", "x-forwarded-for": visitorIp() },
  });
  return { context, page: await context.newPage() };
}

async function expectLanguage(page: Page, lang: "he" | "en") {
  await expect(page.locator("html")).toHaveAttribute("lang", lang, { timeout: 15_000 });
  await expect(page.locator("html")).toHaveAttribute("dir", lang === "he" ? "rtl" : "ltr");
}

/** Sign-up by field names (the labels may be in either language). Waits until the app is open. */
async function signUp(page: Page, name: string): Promise<string> {
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.locator('input[name="firstName"]').fill(name);
  await page.locator('input[name="lastName"]').fill("Grey");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator(`input[name="${CONSENT_FIELD}"]`).check();
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname === "/");
  return email;
}

async function languageOf(email: string) {
  const admin = db();
  for (let p = 1; ; p++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: p, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) {
      const { data: profile } = await admin.from("profiles").select("locale").eq("user_id", u.id).single();
      return { profile: profile?.locale as string | null, metadata: u.user_metadata?.locale as string | undefined };
    }
    if (data.users.length < 1000) throw new Error(`no user ${email}`);
  }
}

/** The globe button on the pages without an account → עברית. */
async function pickOnLoginPage(page: Page) {
  await page.getByRole("button", { name: en.settings.language.title }).click();
  await page.getByRole("menuitemradio", { name: en.settings.language.hebrew }).click();
}

/** Account Settings → Language → tap a language (written in itself). */
async function chooseLanguage(page: Page, lang: "he" | "en") {
  await page.goto(LANGUAGE_PATH);
  const word = lang === "he" ? en.settings.language.hebrew : en.settings.language.english;
  await page.locator(`[lang="${lang}"]`, { hasText: word }).first().click();
  await expectLanguage(page, lang);
}

test("a Hebrew browser signs up in Hebrew; Language → English switches the app and the profile", async ({ browser }) => {
  const { context, page } = await browserIn(browser, "he");
  await page.goto("/signup");
  await expectLanguage(page, "he");
  const email = await signUp(page, "Meredith");
  await expectLanguage(page, "he");
  await expect.poll(() => languageOf(email)).toEqual({ profile: "he", metadata: "he" });

  await page.goto(LANGUAGE_PATH);
  await expect(page.getByRole("heading", { name: he.settings.language.title })).toBeVisible();
  await chooseLanguage(page, "en");
  await expect(page.getByRole("heading", { name: en.settings.language.title })).toBeVisible();
  await expect.poll(async () => (await languageOf(email)).profile).toBe("en");
  await context.close();
});

test("the language follows the account to a second device; server answers come in the caller's language", async ({ browser }) => {
  const one = await browserIn(browser, "en");
  const email = await signUp(one.page, "Cristina");
  await expectLanguage(one.page, "en");
  await chooseLanguage(one.page, "he");
  await expect.poll(() => languageOf(email)).toEqual({ profile: "he", metadata: "he" });

  // Device 2, an English browser: a wrong password is answered in this browser's language (no account yet).
  const two = await browserIn(browser, "en");
  await two.page.goto("/login");
  await expectLanguage(two.page, "en");
  await two.page.locator('input[name="email"]').fill(email);
  await two.page.locator('input[name="password"]').fill(PASSWORD + "nope");
  await two.page.locator('form button[type="submit"]').first().click();
  await expect(two.page.locator("p[role=alert]")).toHaveText(en.errors.wrongLogin);

  // The login page's switch → עברית: the same mistake now comes back in Hebrew.
  await pickOnLoginPage(two.page);
  await expectLanguage(two.page, "he");
  // The page redraws in the new language (the form starts empty again).
  await two.page.locator('input[name="email"]').fill(email);
  await two.page.locator('input[name="password"]').fill(PASSWORD + "nope");
  await two.page.locator('form button[type="submit"]').first().click();
  await expect(two.page.locator("p[role=alert]")).toHaveText(he.errors.wrongLogin);

  // Forget this browser's pick (a pick on the login page would win, see the next test), then log in:
  // the code email is English (only the browser is known), the app turns Hebrew (the profile).
  await two.context.clearCookies();
  await two.page.goto("/login");
  await expectLanguage(two.page, "en");
  await two.page.locator('input[name="email"]').fill(email);
  await two.page.locator('input[name="password"]').fill(PASSWORD);
  const started = Date.now();
  await two.page.locator('form button[type="submit"]').first().click();
  await enterLoginCode(two.page, email, started); // a new browser always gets a code
  await two.page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await expect.poll(() => emailSubjects(email, started), { timeout: 15_000 }).toContainEqual(expect.stringMatching(/is your Studental login code$/));
  await two.page.goto("/");
  await expect.poll(async () => (await two.context.cookies()).find((c) => c.name === appConfig.i18n.localeCookie)?.value).toBe("he");
  await expectLanguage(two.page, "he");

  await one.context.close();
  await two.context.close();
});

test("a language picked on the login page carries into the app and is saved to the account", async ({ browser }) => {
  // An account saved as English.
  const one = await browserIn(browser, "en");
  const email = await signUp(one.page, "Miranda");
  await expect.poll(() => languageOf(email)).toEqual({ profile: "en", metadata: "en" });
  await one.context.close();

  // Another browser (English): pick עברית on the login page, then log in.
  const two = await browserIn(browser, "en");
  await two.page.goto("/login");
  await expectLanguage(two.page, "en");
  await pickOnLoginPage(two.page);
  await expectLanguage(two.page, "he");
  await two.page.locator('input[name="email"]').fill(email);
  await two.page.locator('input[name="password"]').fill(PASSWORD);
  const started = Date.now();
  await two.page.locator('form button[type="submit"]').first().click();
  await enterLoginCode(two.page, email, started);
  await two.page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await two.page.goto("/");
  await expectLanguage(two.page, "he");
  await expect.poll(async () => (await languageOf(email)).profile, { timeout: 15_000 }).toBe("he");
  // Saved: the "picked" mark is gone, and a reload stays Hebrew.
  await expect
    .poll(async () => (await two.context.cookies()).some((c) => c.name === appConfig.i18n.pickedCookie))
    .toBe(false);
  await two.page.reload();
  await expectLanguage(two.page, "he");
  await two.context.close();
});
