/**
 * Start Over, the second-device banner, the unknown-device note and a device whose key fails its check (Revision 4 step 3).
 * Device 1 signs up and adds a patient with a name. Device 2 logs in → Add This Device → Start Over:
 * the old name is gone, the patient's code stays, device 1 is logged out, and new names work on device 2.
 */
import { execFileSync } from "node:child_process";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { logOut } from "./account";
import { addNewPatient, randomPatientName } from "./booking";
import { inboxLink, openInbox } from "./inbox";
import { emailSubjects, logInWithPassword, readStartOverCode } from "./login-code";
import { closeWelcome, welcomeDialog } from "./welcome";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));
const LOCKED = "Patient names are locked on this device.";

const rand = () => Math.floor(Math.random() * 250) + 1;

/** Straight into the local database, past the app: what a database-only break-in could do. */
function sql(query: string): string {
  return execFileSync("docker", ["exec", "supabase_db_studental", "psql", "-U", "postgres", "-tA", "-v", "ON_ERROR_STOP=1", "-c", query], { encoding: "utf8" });
}

/** Today, `steps` grid steps after the time the calendar opens at. */
function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

async function fillTimes(page: Page, from: number, to: number) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(slot(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(slot(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(slot(to).time);
}

async function closeWelcomeIfShown(page: Page) {
  const welcome = welcomeDialog(page);
  if (await welcome.isVisible().catch(() => false)) {
    await welcome.getByRole("button", { name: "OK" }).click();
    await expect(welcome).toHaveCount(0);
  }
}

async function newDevice(browser: Browser) {
  // No service worker: see devices.spec.ts (Playwright's tab crashes when a removed device wipes its copy).
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` },
    serviceWorkers: "block",
  });
  return { context, page: await context.newPage() };
}

async function signUp(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Izzie");
  await page.getByLabel("Last name").fill("Stevens");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: "My Patients" })).toBeVisible();
  await closeWelcomeIfShown(page);
}

async function addOpenSlot(page: Page, from: number, to: number) {
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, from, to);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
}

async function bookNewPatient(page: Page, name: string, from: number, to: number) {
  await page.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(page, from, to);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await addNewPatient(page, name);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]", { hasText: "Booked " })).toBeVisible();
}

test("lost every device: Start Over makes this the only device", async ({ browser }) => {
  test.setTimeout(120_000);
  const email = `start-over-${Date.now()}-${rand()}@test.local`;
  const oldName = randomPatientName();
  const newName = randomPatientName();

  const one = await newDevice(browser);
  const p1 = one.page;
  await signUp(p1, email);
  await p1.getByRole("link", { name: "Calendar", exact: true }).click();
  await addOpenSlot(p1, 0, 4 * HOUR);
  await bookNewPatient(p1, oldName, 0, HOUR);
  await p1.getByRole("link", { name: "My Patients" }).click();
  await expect(p1.getByText(oldName)).toBeVisible({ timeout: 20_000 });
  // On an added device there's nothing to start over.
  await p1.goto("/account/devices/start-over");
  await expect(p1.getByText("This device is already added.")).toBeVisible({ timeout: 20_000 });
  await expect(p1.getByRole("button", { name: "Start Over" })).toHaveCount(0);

  // Device 2: Add This Device → Start Over. Cancel changes nothing; then for real.
  const two = await newDevice(browser);
  const p2 = two.page;
  await p2.goto("/login");
  await logInWithPassword(p2, email, PASSWORD);
  await expect(p2.getByRole("link", { name: "My Patients" })).toBeVisible();
  await closeWelcomeIfShown(p2);
  await p2.getByRole("link", { name: "Add This Device" }).click();
  await p2.getByRole("link", { name: "Start Over" }).click();
  await expect(p2.getByRole("heading", { name: "Start Over", exact: true })).toBeVisible();
  const confirm = p2.getByRole("dialog", { name: "Start Over?" });
  await p2.getByRole("button", { name: "Start Over" }).click();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  await p2.getByRole("button", { name: "Start Over" }).click();
  const asked = Date.now();
  await confirm.getByRole("button", { name: "Start Over" }).click();
  // No passkey on this account: a code is emailed. A wrong one changes nothing.
  await expect(p2.getByText("We emailed a code to")).toBeVisible({ timeout: 20_000 });
  const code = await readStartOverCode(email, asked);
  await p2.getByLabel("Code").fill(code.replace(/^./, (c) => String((Number(c) + 1) % 10)));
  await p2.getByRole("button", { name: "Start Over", exact: true }).click();
  await expect(p2.locator("main p[role=alert]")).toContainText("That code didn't work.");
  await p2.getByLabel("Code").fill(code);
  await p2.getByRole("button", { name: "Start Over", exact: true }).click();
  await expect(p2.locator("p[role=status]")).toContainText("This device is set up", { timeout: 20_000 });
  await p2.getByRole("link", { name: "Done" }).click();
  await expect.poll(() => emailSubjects(email, asked), { timeout: 15_000 }).toContain("Your Studental patient names were reset");

  // The patient stays (code only), the old name is gone, and nothing is locked any more.
  await p2.getByRole("link", { name: "My Patients" }).click();
  await expect(p2.getByRole("listitem", { name: /^Patient / })).toHaveCount(1);
  await expect(p2.getByText(oldName)).toHaveCount(0);
  await expect(p2.getByText(LOCKED)).toHaveCount(0);

  // Device 1 finds out on its next start and is logged out.
  await p1.goto("/");
  await expect(p1).toHaveURL(/\/login/, { timeout: 20_000 });

  // Device 2: a new name is saved and still there after a reload; it's the only device.
  await p2.getByRole("link", { name: "Calendar", exact: true }).click();
  await bookNewPatient(p2, newName, 2 * HOUR, 3 * HOUR);
  await p2.goto("/patients");
  await expect(p2.getByText(newName)).toBeVisible({ timeout: 20_000 });
  await expect(p2.getByText(oldName)).toHaveCount(0);
  await p2.goto("/account/devices");
  await expect(p2.getByRole("list", { name: "My devices" }).getByRole("listitem")).toHaveCount(1);

  // The Inbox tells it too.
  await p2.goto("/");
  await expect(inboxLink(p2, 1)).toBeVisible({ timeout: 20_000 });
  const inbox = await openInbox(p2, 1);
  await expect(inbox.getByText("Your account started over").first()).toBeVisible();

  await one.context.close();
  await two.context.close();
});

test("an account with a passkey can't start over from a password login", async ({ browser }) => {
  const email = `start-over-pk-${Date.now()}-${rand()}@test.local`;
  const one = await newDevice(browser);
  await signUp(one.page, email);
  await expect(one.page.getByRole("note", { name: "Add a second device" })).toBeVisible({ timeout: 20_000 }); // set up
  // Only the app's own list of approved passkeys matters here (a real passkey login: passkeys.spec.ts).
  sql(`insert into private.approved_passkeys (passkey_id, user_id, credential_id)
       select gen_random_uuid(), id, 'test-' || id from auth.users where email = '${email}'`);

  const two = await newDevice(browser);
  const p2 = two.page;
  await p2.goto("/login");
  await logInWithPassword(p2, email, PASSWORD);
  await expect(p2.getByRole("link", { name: "My Patients" })).toBeVisible();
  await p2.goto("/account/devices/start-over");
  await p2.getByRole("button", { name: "Start Over" }).click();
  const asked = Date.now();
  await p2.getByRole("dialog", { name: "Start Over?" }).getByRole("button", { name: "Start Over" }).click();
  await expect(p2.getByText("Your account has a passkey, so Start Over needs a login with it.")).toBeVisible({ timeout: 20_000 });
  await expect(p2.getByRole("button", { name: "Start Over" })).toHaveCount(0);
  expect(await emailSubjects(email, asked)).not.toContain("Your Studental Start Over code");
  await p2.getByRole("button", { name: "Log Out" }).click();
  await expect(p2).toHaveURL(/\/login/, { timeout: 20_000 });

  // Device 1 is untouched.
  await one.page.goto("/account/devices");
  await expect(one.page.getByRole("list", { name: "My devices" }).getByRole("listitem")).toHaveCount(1);
  await one.context.close();
  await two.context.close();
});

test("a recent passkey login starts over without a code; an old one doesn't", async ({ browser }) => {
  const email = `start-over-face-${Date.now()}-${rand()}@test.local`;
  const { context, page } = await newDevice(browser);
  // A fake Face ID that always says yes (like passkeys.spec.ts; needs port 3000 or 3100).
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await signUp(page, email);
  await expect(page.getByRole("note", { name: "Add a second device" })).toBeVisible({ timeout: 20_000 }); // set up
  await logOut(page, "this device");
  await logInWithPassword(page, email, PASSWORD);
  await closeWelcome(page);
  const offer = page.getByRole("dialog", { name: "Log In with a Passkey Next Time?" });
  await offer.getByRole("button", { name: "Turn On" }).click();
  await expect(offer).toHaveCount(0);
  await logOut(page, "this device");
  await expect(page).toHaveURL(/\/login/);

  // The passkey is still here but this device's key is gone (like a new phone with a synced passkey).
  await page.evaluate(async () => {
    for (const { name } of await indexedDB.databases()) {
      await new Promise((done) => {
        const req = indexedDB.deleteDatabase(name!);
        req.onsuccess = req.onerror = req.onblocked = done;
      });
    }
  });
  await page.getByRole("button", { name: "Log In with Passkey" }).click();
  await closeWelcome(page);
  await expect(page.getByText(LOCKED)).toBeVisible({ timeout: 20_000 });

  const confirm = page.getByRole("dialog", { name: "Start Over?" });
  const ask = async () => {
    await page.goto("/account/devices/start-over");
    await page.getByRole("button", { name: "Start Over" }).click();
    await confirm.getByRole("button", { name: "Start Over" }).click();
  };
  /** Moves this account's passkey logins in time, by config minutes. */
  const shift = (sign: "+" | "-") =>
    sql(`update private.verified_sessions v set created_at = v.created_at ${sign} interval '${appConfig.devices.startOverPasskeyMin + 1} minutes'
         from auth.users u where u.id = v.user_id and u.email = '${email}'`);
  shift("-");
  await ask();
  await expect(page.getByText("Your account has a passkey, so Start Over needs a login with it.")).toBeVisible({ timeout: 20_000 });
  shift("+");
  const asked = Date.now();
  await ask();
  await expect(page.locator("p[role=status]")).toContainText("This device is set up", { timeout: 20_000 });
  expect(await emailSubjects(email, asked)).not.toContain("Your Studental Start Over code");
  await context.close();
});

test("one device only: the second-device banner, until Never Show Again", async ({ browser }) => {
  const { context, page } = await newDevice(browser);
  await signUp(page, `nudge-${Date.now()}-${rand()}@test.local`);
  const banner = page.getByRole("note", { name: "Add a second device" });
  await expect(banner).toContainText("Add a second device as a backup.", { timeout: 20_000 });

  /** Taps a button, waits until the server saved it, and checks the banner is gone here and after a reload. */
  async function choose(name: string) {
    const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
    await banner.getByRole("button", { name }).click();
    await expect(banner).toHaveCount(0);
    await saved;
    // The reloaded page asks the server again: wait for that answer before saying "no banner".
    const asked = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
    await page.reload();
    await asked;
    await page.waitForLoadState("networkidle");
    await expect(banner).toHaveCount(0);
  }

  await choose("Never Show Again");
  await context.close();
});

test("a device row planted in the database is found and removed", async ({ browser }) => {
  const { context, page } = await newDevice(browser);
  const email = `planted-${Date.now()}-${rand()}@test.local`;
  await signUp(page, email);
  await expect(page.getByRole("note", { name: "Add a second device" })).toBeVisible({ timeout: 20_000 }); // set up

  // What a database-only break-in could do: copy my row with another public key. Its seal can't be right.
  const planted = sql(
    `insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, secret_box, wrapped_tag)
     select d.user_id, d.public_key || 'x', 'Planted', d.wrapped_key, d.key_version, d.secret_box, d.wrapped_tag
     from public.user_devices d join auth.users u on u.id = d.user_id where u.email = '${email}' returning name`,
  );
  expect(planted).toContain("Planted");

  await page.goto("/account/devices");
  const note = page.getByRole("status").filter({ hasText: "An unknown device was found and removed." });
  await expect(note).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("list", { name: "My devices" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("Planted")).toHaveCount(0);
  await note.getByRole("button", { name: "OK" }).click();
  await expect(note).toHaveCount(0);
  await context.close();
});

test("a device row put back without its seals isn't trusted; the device can be set up again", async ({ browser }) => {
  const { context, page } = await newDevice(browser);
  const email = `unsealed-${Date.now()}-${rand()}@test.local`;
  await signUp(page, email);
  await expect(page.getByRole("note", { name: "Add a second device" })).toBeVisible({ timeout: 20_000 }); // set up

  // psql runs one -c text as one transaction, so the device never sees the moment without a row.
  sql(
    `create temp table was as select d.* from public.user_devices d join auth.users u on u.id = d.user_id where u.email = '${email}';
     delete from public.user_devices where id in (select id from was);
     insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version)
     select user_id, public_key, name, wrapped_key, key_version from was;`,
  );

  // Not unlocked: the note says why, on Home and on My Patients.
  const problem = page.getByRole("note", { name: "Problem with this device" });
  await page.goto("/patients");
  await expect(problem).toContainText("couldn't confirm that its key came from one of your devices", { timeout: 20_000 });
  await page.goto("/");
  await expect(problem).toBeVisible({ timeout: 20_000 });

  // Cancel keeps it; then for real: the page reloads and this device waits for approval like a new one.
  await problem.getByRole("button", { name: "Set Up This Device Again" }).click();
  const confirm = page.getByRole("dialog", { name: "Set Up This Device Again?" });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(problem).toBeVisible();
  await problem.getByRole("button", { name: "Set Up This Device Again" }).click();
  await confirm.getByRole("button", { name: "Set Up Again" }).click();
  await expect(page.getByText(LOCKED)).toBeVisible({ timeout: 20_000 });
  await expect(problem).toHaveCount(0);
  await page.getByRole("link", { name: "Add This Device" }).click();
  await expect(page.getByLabel("Device code")).toBeVisible();
  await context.close();
});
