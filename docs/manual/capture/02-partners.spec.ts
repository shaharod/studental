/**
 * Chapter 3: partners. Meredith makes an invite link; Cristina opens it, signs up and joins;
 * Meredith's screen says she joined.
 */
import { expect, test } from "@playwright/test";
import { CRISTINA, MEREDITH, PASSWORD, T, phone, rx, savePhone, shot } from "./helpers";

test("partners: invite and join", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/account");
  await shot(m.page, "partners-row", m.page.getByRole("link", { name: new RegExp(`^${rx(T.settings.partners.title)}`) }));
  await m.page.getByRole("link", { name: new RegExp(`^${rx(T.settings.partners.title)}`) }).click();
  await expect(m.page.getByRole("heading", { name: T.settings.partners.title })).toBeVisible();
  await shot(m.page, "partners-none");
  await m.page.getByRole("link", { name: T.settings.partners.add }).click();
  const linkBox = m.page.getByLabel(T.settings.partners.linkLabel);
  await expect(linkBox).toContainText("/join/");
  const link = ((await linkBox.textContent()) ?? "").trim();
  expect(new URL(link).origin).toBe(new URL(m.page.url()).origin); // never the live site
  await shot(m.page, "partners-invite", m.page.getByRole("button", { name: T.settings.partners.copyLink }));

  // Cristina opens the link on her phone: log in or sign up first.
  const c = await phone(browser, CRISTINA, true);
  await c.context.addInitScript(() => localStorage.setItem("sd_install_banner_snoozed_at", String(Date.now())));
  await c.page.goto(link);
  await expect(c.page.getByText(T.auth.login.joinNotice)).toBeVisible();
  await shot(c.page, "partners-open-link", c.page.getByRole("link", { name: T.auth.login.signUp }));
  await c.page.getByRole("link", { name: T.auth.login.signUp }).click();
  await c.page.getByLabel(T.auth.signup.firstName).fill(CRISTINA.first);
  await c.page.getByLabel(T.auth.signup.lastName).fill(CRISTINA.last);
  await c.page.getByLabel(T.auth.email).fill(CRISTINA.email);
  await c.page.getByLabel(T.auth.password).fill(PASSWORD);
  await c.page.getByRole("checkbox", { name: new RegExp(rx(T.auth.signup.privacy)) }).check();
  await c.page.getByRole("button", { name: T.auth.signup.submit }).click();
  await expect(c.page.getByRole("heading", { name: T.settings.partners.confirmTitle(MEREDITH.first) })).toBeVisible();
  await shot(c.page, "partners-join", c.page.getByRole("button", { name: T.settings.partners.joinButton, exact: true }));
  await c.page.getByRole("button", { name: T.settings.partners.joinButton, exact: true }).click();
  await expect(c.page.getByRole("heading", { name: T.settings.partners.title })).toBeVisible();
  await expect(c.page.getByText(`${MEREDITH.first} ${MEREDITH.last}`, { exact: true })).toBeVisible();
  await shot(c.page, "partners-list");
  // Cristina has one device too: hide her second-device reminder for the later pictures.
  await c.page.goto("/");
  const reminder = c.page.getByRole("note", { name: T.devices.second.label });
  await expect(reminder).toBeVisible({ timeout: 20_000 });
  await reminder.getByRole("button", { name: T.devices.second.never }).click();
  await expect(reminder).toBeHidden();

  // Meredith's screen notices.
  await expect(m.page.getByText(T.settings.partners.joined(CRISTINA.first))).toBeVisible({ timeout: 30_000 });
  await shot(m.page, "partners-joined");

  // Join a Partner (pasting a link): the screen only.
  await m.page.goto("/account/partners/join");
  await shot(m.page, "partners-paste");

  await savePhone(m.context, MEREDITH);
  await savePhone(c.context, CRISTINA);
});
