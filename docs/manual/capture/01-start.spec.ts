/**
 * Chapter 1–2: sign up, log in, install the app, the welcome message, and My Devices
 * (the first phone sets itself up by itself). Starts from scratch: the two demo students are removed first.
 */
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { CRISTINA, LOCAL_DB_CONTAINER, MEREDITH, PASSWORD, closeWelcome, phone, savePhone, shot } from "./helpers";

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
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("First name").fill(MEREDITH.first);
  await page.getByLabel("Last name").fill(MEREDITH.last);
  await page.getByLabel("Email").fill(MEREDITH.email);
  await page.getByLabel("Password").fill(PASSWORD);
  const consent = page.getByRole("checkbox", { name: /I accept the Privacy Policy/ });
  await consent.check();
  await shot(page, "start-signup", [consent, page.getByRole("button", { name: "Create account" })]);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Meredith!$/ })).toBeVisible();

  // Home, empty, with the install bar at the top.
  await shot(page, "start-home-new", page.getByRole("button", { name: /Install .* on this device/ }));
  await page.getByRole("button", { name: /Install .* on this device/ }).click();
  await shot(page, "start-install-steps");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Not now" }).click();

  // The user guide: the book icon next to the greeting.
  const book = page.getByRole("link", { name: "User guide" });
  await shot(page, "start-guide-icon", book);
  await book.click();
  await expect(page.getByRole("heading", { name: "User Guide" })).toBeVisible();
  await shot(page, "start-guide", page.getByRole("link", { name: "Download the guide (PDF)" }));
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");

  // The Account menu and Account Settings.
  await page.getByRole("button", { name: "Account" }).click();
  await shot(page, "account-menu", page.getByRole("menu"));
  await page.getByRole("menuitem", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
  await shot(page, "account-settings-new");

  // My Devices: this phone set itself up at sign-up (Revision 4).
  await page.getByRole("link", { name: "My Devices" }).click();
  await expect(page.getByRole("heading", { name: "My Devices" })).toBeVisible();
  await expect(page.getByText("This Device")).toBeVisible();
  await shot(page, "devices-one", page.getByText("This Device"));

  // This Device.
  await page.getByRole("link", { name: "Account Settings" }).click();
  await page.getByRole("link", { name: "This Device" }).click();
  await expect(page.getByRole("heading", { name: "This Device" })).toBeVisible();
  await shot(page, "device");

  // Log out, and log in again: the welcome message.
  await page.getByRole("link", { name: "Account Settings" }).click();
  await page.getByRole("link", { name: "Back" }).click();
  // Right after Back the page may not answer taps yet: tap until the menu is open.
  await expect(async () => {
    await page.getByRole("button", { name: "Account" }).click();
    await expect(page.getByRole("menuitem", { name: "Log Out" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await page.getByRole("menuitem", { name: "Log Out" }).click();
  await shot(page, "account-logout");
  await page.getByRole("dialog", { name: "Log out of this device?" }).getByRole("button", { name: "Log Out" }).click();

  // Forgot Password (L2): the request and the "check your email" answer (the local email server gets the link).
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot Password" })).toBeVisible();
  await page.getByLabel("Email").fill(MEREDITH.email);
  await shot(page, "start-forgot", page.getByRole("button", { name: "Send Link" }));
  await page.getByRole("button", { name: "Send Link" }).click();
  await expect(page.getByRole("heading", { name: "Check Your Email" })).toBeVisible();
  await shot(page, "start-check-email");
  await page.getByRole("link", { name: "Back to Log In" }).click();

  await page.getByLabel("Email").fill(MEREDITH.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await shot(page, "start-login", page.getByRole("button", { name: /Log in/i }));
  await page.getByRole("button", { name: /Log in/i }).click();
  const welcome = page.getByRole("dialog", { name: "Welcome!" });
  await expect(welcome).toBeVisible();
  await shot(page, "start-welcome");
  await closeWelcome(page);

  await savePhone(context, MEREDITH);
  await context.close();
});
