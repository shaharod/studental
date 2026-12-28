/**
 * Passkey login (Revision 4 step 2) with Chromium's virtual authenticator (a fake Face ID).
 * Needs the page's address to be one of the passkey addresses in supabase/config.jsonc
 * (webauthn.rp_origins: localhost:3000 and :3100).
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { backFromSettingsScreen, logOut, openAccountSettings } from "./account";
import { enterLoginCode } from "./login-code";
import { closeWelcome, welcomeDialog } from "./welcome";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}

/** Gives this browser a fake Face ID (a platform authenticator that always says "yes, it's me"). */
async function addFakeFaceId(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

const offer = (page: Page) => page.getByRole("dialog", { name: "Log In with a Passkey Next Time?" });

test("passkey: offered after a password login, then logs in with Face ID; removed = no more passkey login", async ({ page, context }) => {
  await addFakeFaceId(context, page);
  const email = `grey-${Date.now()}-${rand()}@test.local`;

  // Sign up, log out, log in with password + emailed code.
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Meredith");
  await page.getByLabel("Last name").fill("Grey");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Meredith!$/ })).toBeVisible();
  await logOut(page, "this device");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  const sent = Date.now();
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await enterLoginCode(page, email, sent);

  // Welcome, then the offer: Turn On makes a passkey here.
  await closeWelcome(page);
  await expect(offer(page)).toBeVisible();
  await offer(page).getByRole("button", { name: "Turn On" }).click();
  await expect(offer(page)).toHaveCount(0);

  // Log out, log in with the passkey: straight in, no code, no offer.
  await logOut(page, "this device");
  await page.getByRole("button", { name: "Log In with Passkey" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Meredith!$/ })).toBeVisible();
  await expect(welcomeDialog(page)).toBeVisible();
  await closeWelcome(page);
  await expect(offer(page)).toHaveCount(0);

  // Account Settings → Passkeys: listed; rename with the pencil.
  await openAccountSettings(page);
  await page.getByRole("link", { name: "Passkeys" }).click();
  await expect(page.getByRole("heading", { name: "Passkeys" })).toBeVisible();
  const list = page.getByRole("list", { name: "My passkeys" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await list.getByRole("button", { name: /^Rename / }).click();
  const rename = page.getByRole("dialog", { name: "Rename Passkey" });
  await rename.getByLabel("Name").fill("Meredith's Phone");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(list).toContainText("Meredith's Phone");

  // Remove it (red trash): the passkey can't log in any more.
  await list.getByRole("button", { name: "Remove Meredith's Phone" }).click();
  await page.getByRole("dialog", { name: "Remove Meredith's Phone?" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No passkeys yet.")).toBeVisible();
  await backFromSettingsScreen(page);
  await expect(page.getByRole("heading", { name: /^Good \w+, Meredith!$/ })).toBeVisible();
  await logOut(page, "this device");
  await page.getByRole("button", { name: "Log In with Passkey" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("isn't set up for Studental");
  await expect(page).toHaveURL(/\/login$/);
});

test("Not Now: the offer doesn't come back on this device for a while", async ({ page, context }) => {
  await addFakeFaceId(context, page);
  const email = `yang-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Cristina");
  await page.getByLabel("Last name").fill("Yang");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Cristina!$/ })).toBeVisible();

  for (const round of [1, 2]) {
    await logOut(page, "this device");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    const sent = Date.now();
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    if (round === 1) await enterLoginCode(page, email, sent); // round 2: this browser is trusted
    await closeWelcome(page);
    if (round === 1) {
      await offer(page).getByRole("button", { name: "Not Now" }).click();
      await expect(offer(page)).toHaveCount(0);
    } else {
      await expect(page.getByRole("heading", { name: /^Good \w+, Cristina!$/ })).toBeVisible();
      await expect(offer(page)).toHaveCount(0);
    }
  }
});
