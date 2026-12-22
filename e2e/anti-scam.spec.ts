/**
 * Anti-scam (M5 L1): the "never ask" line on login; names are letters only (sign-up, Edit Name);
 * a name change tells the partner with a fixed sentence (old → new full name); no web address in a
 * procedure name (the database refuses it, the screen says why).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { NAME_LETTERS_ONLY } from "../src/lib/auth/validation";
import { NEVER_ASK } from "../src/lib/security/never-ask";
import { NO_LINKS_MESSAGE } from "../src/lib/text/no-links";
import { addNewPatient } from "./booking";
import { expectCurrentView, openInbox, rowButton } from "./inbox";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function fillSignUp(page: Page, first: string, email: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

async function signUp(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await fillSignUp(page, name, email);
  await expect(page.getByRole("heading", { name: new RegExp(`^Good \\w+, ${name}!$`) })).toBeVisible();
  return { page, context, id: await userId(email) };
}

async function userId(email: string): Promise<string> {
  const admin = db();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (data.users.length < 1000) throw new Error(`no user ${email}`);
  }
}

/** Test setup only: make two people partners. */
async function pair(a: string, b: string) {
  const [x, y] = [a, b].sort();
  const { error } = await db().from("partner_links").insert({ user_a: x, user_b: y });
  expect(error).toBeNull();
}

test("login says Studental never asks for the password or recovery key", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText(NEVER_ASK)).toBeVisible();
});

test("sign-up refuses a name with digits or a web address", async ({ page }) => {
  await fillSignUp(page, "evil.com", `scam-${Date.now()}-${rand()}@test.local`);
  await expect(page.getByText(NAME_LETTERS_ONLY)).toBeVisible();
  await expect(page).toHaveURL(/\/signup/);
});

test("a name change: letters only; the partner is told the old and the new full name", async ({ browser }) => {
  const cristina = await signUp(browser, "Cristina");
  const miranda = await signUp(browser, "Miranda");
  await pair(cristina.id, miranda.id);

  await cristina.page.goto("/account");
  await cristina.page.getByRole("button", { name: "Edit name" }).click();
  const dialog = cristina.page.getByRole("dialog", { name: "Edit Name" });
  await dialog.getByLabel("Last name").fill("Support 0501234567");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(cristina.page.locator("p[role=alert]")).toHaveText(NAME_LETTERS_ONLY);
  await dialog.getByLabel("Last name").fill("Yang-Shepherd");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cristina.page.getByText("Cristina Yang-Shepherd", { exact: true })).toBeVisible();

  // Miranda: one unread message in Schedule, a fixed sentence, no buttons.
  const inbox = await openInbox(miranda.page, 1);
  await expectCurrentView(miranda.page, "Schedule");
  await rowButton(inbox, "Cristina Tester changed their name").click();
  await expect(inbox.getByText("Cristina Tester changed their name to Cristina Yang-Shepherd.")).toBeVisible();
  await expect(inbox.getByRole("button", { name: /Open the Same|Remove Mine Too|Stop Showing/ })).toHaveCount(0);

  await cristina.context.close();
  await miranda.context.close();
});

test("a procedure with a web address is refused, with the reason", async ({ browser }) => {
  const { page, context } = await signUp(browser, "Izzie");
  const [h, m] = openAt.split(":").map(Number);
  const at = (steps: number) => DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h, minutes: m + steps * gridMin });
  const fillTimes = async (from: number, to: number) => {
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Date").fill(at(from).toFormat("yyyy-MM-dd"));
    await dialog.getByLabel("From", { exact: true }).fill(at(from).toFormat("HH:mm"));
    await dialog.getByLabel("To", { exact: true }).fill(at(to).toFormat("HH:mm"));
  };

  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(0, 2 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();

  await page.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(0, HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup, pay at bit.ly/pay");
  await addNewPatient(page);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.getByRole("dialog").getByText(NO_LINKS_MESSAGE)).toBeVisible();

  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await context.close();
});
