/**
 * Partners (M2-A): Add a Partner makes a one-time link; the partner opens it (logged in, logged out,
 * or pasted into Join a Partner), confirms "Join <name>'s Calendar?", and both see each other.
 * Removing a partner ends it; a used link never works again.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

function newEmail(name: string) {
  return `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
}

/** Fills in and sends the sign-up form (already on the sign-up page). */
async function fillSignUp(page: Page, name: string, email: string) {
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function signUp(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/signup");
  await fillSignUp(page, name, newEmail(name));
  await expect(page.getByRole("heading", { name: new RegExp(`^Good \\w+, ${name}!$`) })).toBeVisible();
  return { page, context };
}

/** Account Settings → Partner → Add a Partner: returns the invite link shown. */
async function makeInviteLink(page: Page): Promise<string> {
  await page.goto("/account/partner");
  await page.getByRole("link", { name: "Add a Partner" }).click();
  await expect(page.getByRole("heading", { name: "Add a Partner" })).toBeVisible();
  const link = page.getByLabel("Invite link");
  await expect(link).toContainText("/join/");
  await expect(page.getByText(`Works once. Expires in ${appConfig.invite.expiryMin} minutes.`)).toBeVisible();
  return (await link.textContent())!.trim();
}

/** On the join page: "Join <name>'s Calendar?" → Join → the Partner screen names them. */
async function confirmJoin(page: Page, inviter: string) {
  await expect(page.getByRole("heading", { name: `Join ${inviter}'s Calendar?` })).toBeVisible();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Partner" })).toBeVisible();
  await expect(page.getByText(`${inviter} Tester`, { exact: true })).toBeVisible(); // full name here
}

test("invite by link: the partner joins, both see each other, a used link fails, then remove", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");

  const link = await makeInviteLink(alice.page);
  await bob.page.goto(link);
  await confirmJoin(bob.page, "Alice");

  // Alice's screen notices by itself.
  await expect(alice.page.getByRole("status")).toContainText("Bob joined");
  await alice.page.goto("/account");
  await expect(alice.page.getByRole("link", { name: /Partner/ })).toContainText("Bob");

  // The same link never works again.
  const carol = await signUp(browser, "Carol");
  await carol.page.goto(link);
  await expect(carol.page.locator("p[role=alert]")).toHaveText(/already used/);

  // Bob removes Alice: both are back to Add / Join.
  await bob.page.goto("/account/partner");
  await bob.page.getByRole("button", { name: "Remove Alice as Partner" }).click();
  const dialog = bob.page.getByRole("dialog", { name: "Remove Alice as Partner?" });
  await expect(dialog.getByText("Past appointments stay in both your histories.")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(bob.page.getByRole("link", { name: "Add a Partner" })).toBeVisible();
  await alice.page.goto("/account/partner");
  await expect(alice.page.getByRole("link", { name: "Join a Partner" })).toBeVisible();

  for (const p of [alice, bob, carol]) await p.context.close();
});

test("a link opened while logged out: sign up first, then join", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const link = await makeInviteLink(alice.page);

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?join=/);
  await expect(page.getByText("Log in to join your partner's calendar.")).toBeVisible();
  await page.getByRole("link", { name: "Sign up" }).click();
  await fillSignUp(page, "Dan", newEmail("Dan"));
  await confirmJoin(page, "Alice");

  await context.close();
  await alice.context.close();
});

test("Join a Partner: paste the link", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  const link = await makeInviteLink(alice.page);

  await bob.page.goto("/account/partner");
  await bob.page.getByRole("link", { name: "Join a Partner" }).click();
  await bob.page.getByLabel("Invite link").fill("not a link");
  await bob.page.getByRole("button", { name: "Join" }).click();
  await expect(bob.page.locator("p[role=alert]")).toHaveText(/doesn't look like an invite link/);
  await bob.page.getByLabel("Invite link").fill(`  ${link}  `);
  await bob.page.getByRole("button", { name: "Join" }).click();
  await confirmJoin(bob.page, "Alice");

  await alice.context.close();
  await bob.context.close();
});

test("my name: shown on Account Settings, edited with the pencil; my partner sees the new first name", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  await bob.page.goto(await makeInviteLink(alice.page));
  await confirmJoin(bob.page, "Alice");

  await alice.page.goto("/account");
  await expect(alice.page.getByText("Alice Tester", { exact: true })).toBeVisible();
  await alice.page.getByRole("button", { name: "Edit name" }).click();
  const dialog = alice.page.getByRole("dialog", { name: "Edit Name" });
  await dialog.getByLabel("First name").fill("  ");
  await dialog.getByLabel("Last name").fill("Grey");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(alice.page.locator("p[role=alert]")).toHaveText("Enter your first name.");
  await dialog.getByLabel("First name").fill(" Meredith ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(alice.page.getByText("Meredith Grey", { exact: true })).toBeVisible();

  // Bob: Account Settings says "Meredith" (first name); the Partner screen, the full name.
  await bob.page.goto("/account");
  await expect(bob.page.getByRole("link", { name: /Partner/ })).toContainText("Meredith");
  await bob.page.goto("/account/partner");
  await expect(bob.page.getByText("Meredith Grey", { exact: true })).toBeVisible();
  await expect(bob.page.getByRole("button", { name: "Remove Meredith as Partner" })).toBeVisible();

  await alice.context.close();
  await bob.context.close();
});
