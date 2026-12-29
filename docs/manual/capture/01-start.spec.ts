/**
 * Chapter 1–2: sign up, log in, install the app, the welcome message, and My Devices
 * (the first phone sets itself up by itself). Starts from scratch: the two demo students are removed first.
 */
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readLoginCode } from "../../../e2e/login-code";
import { appConfig } from "../../../src/config/app.config";
import { WIDE, PHONE } from "./inbox";
import { CRISTINA, LOCAL_DB_CONTAINER, MEREDITH, PASSWORD, T, closeWelcome, greeting, openAccountMenu, phone, rx, savePhone, shot } from "./helpers";

const APP = appConfig.pwa.shortName;

test("getting started and my devices", async ({ browser }) => {
  // A clean start: remove the demo students from the last run (only these two made-up accounts).
  // Straight in the local database (the app never deletes accounts; their workspaces hold them).
  const emails = [MEREDITH.email, CRISTINA.email].map((e) => `'${e}'`).join(",");
  execFileSync("docker", ["exec", "-i", LOCAL_DB_CONTAINER, "psql", "-U", "postgres", "-q", "-v", "ON_ERROR_STOP=1"], {
    input: `begin;
      create temp table demo as select id from auth.users where email in (${emails});
      delete from public.appointments where created_by in (select id from demo) or owner_user_id in (select id from demo);
      delete from public.workspaces where owner_user_id in (select id from demo);
      delete from auth.users where id in (select id from demo);
      commit;`,
  });

  const { context, page } = await phone(browser, MEREDITH, true);

  // Sign up.
  await page.goto("/login");
  await shot(page, "start-login-empty");
  await page.getByRole("link", { name: T.auth.login.signUp }).click();
  await page.getByLabel(T.auth.signup.firstName).fill(MEREDITH.first);
  await page.getByLabel(T.auth.signup.lastName).fill(MEREDITH.last);
  await page.getByLabel(T.auth.email).fill(MEREDITH.email);
  await page.getByLabel(T.auth.password).fill(PASSWORD);
  const consent = page.getByRole("checkbox", { name: new RegExp(rx(T.auth.signup.privacy)) });
  await consent.check();
  await shot(page, "start-signup", [consent, page.getByRole("button", { name: T.auth.signup.submit })]);
  await page.getByRole("button", { name: T.auth.signup.submit }).click();
  await expect(greeting(page)).toBeVisible();

  // The second-device reminder (one device only): pictured, then Never Show Again, so later Home pictures don't have it.
  const reminder = page.getByRole("note", { name: T.devices.second.label });
  await expect(reminder).toBeVisible({ timeout: 20_000 });
  await shot(page, "home-second-device", reminder);
  await reminder.getByRole("button", { name: T.devices.second.never }).click();
  await expect(reminder).toBeHidden();

  // Home, empty, with the install bar at the top.
  await shot(page, "start-home-new", page.getByRole("button", { name: T.pwa.banner(APP) }));
  await page.getByRole("button", { name: T.pwa.banner(APP) }).click();
  await shot(page, "start-install-steps");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: T.pwa.notNow }).click();

  // Home on a computer: the sidebar instead of the tab bar and the top row.
  await page.setViewportSize(WIDE);
  await shot(page, "start-computer");
  await page.setViewportSize(PHONE);

  // The user guide: in the Account menu (the circle with the initials).
  await openAccountMenu(page);
  const book = page.getByRole("menuitem", { name: T.nav.userGuide });
  await shot(page, "start-guide-icon", book);
  await book.click();
  await expect(page.getByRole("heading", { name: T.nav.userGuide })).toBeVisible();
  await shot(page, "start-guide", page.getByRole("link", { name: T.ui.guideDownload }));
  await page.getByRole("link", { name: T.common.back }).click();
  await expect(page.getByRole("link", { name: T.nav.tabs.home, exact: true })).toHaveAttribute("aria-current", "page");

  // The Account menu and Account Settings.
  const circle = page.getByRole("button", { name: T.nav.account, exact: true });
  await openAccountMenu(page);
  await shot(page, "account-menu", circle);
  await page.getByRole("menuitem", { name: T.nav.accountSettings }).click();
  await expect(page.getByRole("heading", { name: T.nav.accountSettings })).toBeVisible();
  await shot(page, "account-settings-new");

  // Language: English / עברית (and, in Hebrew, Address Me As).
  await page.getByRole("link", { name: new RegExp(`^${rx(T.settings.language.row)}`) }).click();
  await expect(page.getByRole("heading", { name: T.settings.language.title })).toBeVisible();
  await shot(page, "account-language");
  await page.getByRole("link", { name: T.nav.accountSettings }).click();

  // My Devices: this phone set itself up at sign-up (Revision 4).
  await page.getByRole("link", { name: T.settings.rows.myDevices }).click();
  await expect(page.getByRole("heading", { name: T.settings.rows.myDevices })).toBeVisible();
  await expect(page.getByText(T.settings.rows.thisDevice)).toBeVisible();
  await shot(page, "devices-one", page.getByText(T.settings.rows.thisDevice));

  // This Device.
  await page.getByRole("link", { name: T.nav.accountSettings }).click();
  await page.getByRole("link", { name: T.settings.rows.thisDevice }).click();
  await expect(page.getByRole("heading", { name: T.settings.rows.thisDevice })).toBeVisible();
  await shot(page, "device");

  // Log out, and log in again: the welcome message.
  await page.getByRole("link", { name: T.nav.accountSettings }).click();
  await page.getByRole("link", { name: T.common.back }).click();
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: T.nav.logOut }).click();
  await shot(page, "account-logout");
  await page.getByRole("dialog", { name: T.nav.logOutHere }).getByRole("button", { name: T.nav.logOut }).click();

  // Forgot Password (L2): the request and the "check your email" answer (the local email server gets the link).
  await page.getByRole("link", { name: T.auth.login.forgot }).click();
  await expect(page.getByRole("heading", { name: T.auth.forgot.title })).toBeVisible();
  await page.getByLabel(T.auth.email).fill(MEREDITH.email);
  await shot(page, "start-forgot", page.getByRole("button", { name: T.auth.forgot.submit }));
  await page.getByRole("button", { name: T.auth.forgot.submit }).click();
  await expect(page.getByRole("heading", { name: T.auth.code.title })).toBeVisible();
  await shot(page, "start-check-email");
  await page.getByRole("link", { name: T.auth.checkEmail.backToLogin }).click();

  // A fake Face ID on this phone (Chromium's virtual authenticator), for the passkey pictures.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  // Email + password: a phone that hasn't passed the emailed code yet gets Check Your Email.
  await page.getByLabel(T.auth.email).fill(MEREDITH.email);
  await page.getByLabel(T.auth.password).fill(PASSWORD);
  await shot(page, "start-login", page.getByRole("button", { name: T.auth.login.submit, exact: true }));
  const sent = Date.now();
  await page.getByRole("button", { name: T.auth.login.submit, exact: true }).click();
  await expect(page.getByRole("heading", { name: T.auth.code.title })).toBeVisible();
  await page.getByLabel(T.auth.code.label).fill(await readLoginCode(MEREDITH.email, sent));
  await shot(page, "start-code", page.getByLabel(T.auth.code.label));
  await page.getByRole("button", { name: T.auth.code.submit }).click();
  const welcome = page.getByRole("dialog", { name: T.home.welcomeTitle });
  await expect(welcome).toBeVisible();
  await shot(page, "start-welcome");
  await welcome.getByRole("button", { name: T.common.ok }).click();

  // Then the passkey offer: Turn On.
  const offer = page.getByRole("dialog", { name: T.home.passkeyTitle });
  await expect(offer).toBeVisible();
  await shot(page, "start-passkey-offer", offer.getByRole("button", { name: T.home.turnOn }));
  await offer.getByRole("button", { name: T.home.turnOn }).click();
  await expect(offer).toHaveCount(0);

  // Account Settings → Passkeys.
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: T.nav.accountSettings }).click();
  await page.getByRole("link", { name: T.auth.passkeys.title }).click();
  await expect(page.getByRole("heading", { name: T.auth.passkeys.title })).toBeVisible();
  const list = page.getByRole("list", { name: T.auth.passkeys.listLabel });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await shot(page, "account-passkeys", page.getByRole("button", { name: T.auth.passkeys.add }));

  // Log out, and log in with the passkey.
  await page.getByRole("link", { name: T.nav.accountSettings }).click();
  await page.getByRole("link", { name: T.common.back }).click();
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: T.nav.logOut }).click();
  await page.getByRole("dialog", { name: T.nav.logOutHere }).getByRole("button", { name: T.nav.logOut }).click();
  const passkeyButton = page.getByRole("button", { name: T.auth.passkey.logIn });
  await expect(passkeyButton).toBeVisible();
  await shot(page, "start-login-passkey", passkeyButton);
  await passkeyButton.click();
  await closeWelcome(page);
  await expect(greeting(page)).toBeVisible();

  await savePhone(context, MEREDITH);
  await context.close();
});
