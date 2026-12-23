/**
 * Chapter 3: partners. Meredith makes an invite link; Cristina opens it, signs up and joins;
 * Meredith's screen says she joined. Cristina also turns on sync (no pictures: chapter 2 shows it).
 */
import { expect, test } from "@playwright/test";
import { CRISTINA, MEREDITH, PASSWORD, phone, savePhone, shot } from "./helpers";

test("partners: invite and join", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/account");
  await shot(m.page, "partners-row", m.page.getByRole("link", { name: /^Partners/ }));
  await m.page.getByRole("link", { name: /^Partners/ }).click();
  await expect(m.page.getByRole("heading", { name: "Partners" })).toBeVisible();
  await shot(m.page, "partners-none");
  await m.page.getByRole("link", { name: "Add a Partner" }).click();
  const linkBox = m.page.getByLabel("Invite link");
  await expect(linkBox).toContainText("/join/");
  const link = ((await linkBox.textContent()) ?? "").trim();
  expect(new URL(link).origin).toBe(new URL(m.page.url()).origin); // never the live site
  await shot(m.page, "partners-invite", m.page.getByRole("button", { name: /Copy link/ }));

  // Cristina opens the link on her phone: log in or sign up first.
  const c = await phone(browser, CRISTINA, true);
  await c.context.addInitScript(() => localStorage.setItem("sd_install_banner_snoozed_at", String(Date.now())));
  await c.page.goto(link);
  await expect(c.page.getByText("Log in to add your partner.")).toBeVisible();
  await shot(c.page, "partners-open-link", c.page.getByRole("link", { name: "Sign up" }));
  await c.page.getByRole("link", { name: "Sign up" }).click();
  await c.page.getByLabel("First name").fill(CRISTINA.first);
  await c.page.getByLabel("Last name").fill(CRISTINA.last);
  await c.page.getByLabel("Email").fill(CRISTINA.email);
  await c.page.getByLabel("Password").fill(PASSWORD);
  await c.page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await c.page.getByRole("button", { name: "Create account" }).click();
  await expect(c.page.getByRole("heading", { name: "Add Meredith as a Partner?" })).toBeVisible();
  await shot(c.page, "partners-join", c.page.getByRole("button", { name: "Join", exact: true }));
  await c.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(c.page.getByRole("heading", { name: "Partners" })).toBeVisible();
  await expect(c.page.getByText("Meredith Grey", { exact: true })).toBeVisible();
  await shot(c.page, "partners-list");

  // Meredith's screen notices.
  await expect(m.page.getByText("Cristina joined")).toBeVisible({ timeout: 30_000 });
  await shot(m.page, "partners-joined");

  // Join a Partner (pasting a link): the screen only.
  await m.page.goto("/account/partners/join");
  await shot(m.page, "partners-paste");

  // Cristina turns on sync too.
  await c.page.goto("/account/sync");
  await c.page.getByRole("button", { name: "Turn on sync" }).click();
  const setup = c.page.getByRole("dialog", { name: "Sync Across My Devices" });
  const key = ((await setup.getByLabel("Your recovery key").textContent()) ?? "").trim();
  await setup.getByRole("button", { name: "I saved it" }).click();
  await setup.getByLabel(/^Last \d+ characters$/).fill(key.replace(/[\s-]/g, "").slice(-4));
  await setup.getByRole("button", { name: "Turn on sync" }).click();
  await expect(c.page.getByText("✓ Synced on this device")).toBeVisible();

  await savePhone(m.context, MEREDITH);
  await savePhone(c.context, CRISTINA);
});
