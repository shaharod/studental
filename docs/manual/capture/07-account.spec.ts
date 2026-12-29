/**
 * Chapter 10: Account Settings, and a new phone. Edit Name, Delete My Account (asked, not done), Remove a partner (asked, not done),
 * Log out of all devices (asked, not done). Then Meredith logs in on a new phone: codes only until her
 * first phone approves it (Add This Device → Approve a Device → type the code). Then My Devices with
 * both phones, and removing one (asked, not done). Last: the Notifications switch on This Device, as in the installed app.
 */
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { CRISTINA, MEREDITH, PASSWORD, PATIENTS, LOCAL_DB_CONTAINER, T, closeWelcome, like, phone, rx, shot, tab } from "./helpers";
import { enterLoginCode } from "../../../e2e/login-code";
import { DELETE_WORD } from "../../../src/lib/auth/account-constants";

test("account settings and a new phone", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/account");
  await shot(m.page, "account-settings");
  await m.page.getByRole("button", { name: T.settings.name.edit }).click();
  await shot(m.page, "account-name");
  await m.page.getByRole("dialog", { name: T.settings.name.title }).getByRole("button", { name: T.common.cancel, exact: true }).click();

  await m.page.getByRole("button", { name: T.settings.logOutAll.row }).click();
  await shot(m.page, "account-logout-all");
  await m.page.getByRole("dialog", { name: T.settings.logOutAll.title }).getByRole("button", { name: T.common.cancel, exact: true }).click();

  // Delete My Account (L3): asked, not done.
  await m.page.getByRole("button", { name: T.settings.deleteAccount.row }).click();
  const del = m.page.getByRole("dialog", { name: T.settings.deleteAccount.title });
  await expect(del.getByRole("button", { name: T.settings.deleteAccount.confirm })).toBeVisible();
  await shot(m.page, "account-delete", del.getByLabel(T.settings.deleteAccount.typeWord(DELETE_WORD)));
  await del.getByRole("button", { name: T.common.cancel, exact: true }).click();

  await m.page.getByRole("link", { name: new RegExp(`^${rx(T.settings.partners.title)}`) }).click();
  await m.page.getByRole("button", { name: T.settings.partners.removeLabel(CRISTINA.first) }).click();
  await expect(m.page.getByRole("dialog", { name: T.settings.partners.removeTitle(CRISTINA.first) }).getByRole("button", { name: T.settings.partners.remove })).toBeEnabled();
  await shot(m.page, "partners-remove");
  await m.page.getByRole("dialog", { name: T.settings.partners.removeTitle(CRISTINA.first) }).getByRole("button", { name: T.common.cancel, exact: true }).click();

  // A new phone: log in, the names show as codes until the first phone approves it.
  // (A re-run of this file only: the extra phone from the last run goes, so the first phone is the only one.)
  execFileSync("docker", ["exec", "-i", LOCAL_DB_CONTAINER, "psql", "-U", "postgres", "-q", "-v", "ON_ERROR_STOP=1"], {
    input: `delete from public.user_devices d using auth.users u
      where u.id = d.user_id and u.email = '${MEREDITH.email}'
        and d.id <> (select id from public.user_devices where user_id = u.id order by created_at limit 1);`,
  });
  const n = await phone(browser, MEREDITH, true, "meredith-new");
  await n.context.addInitScript(() => localStorage.setItem("sd_install_banner_snoozed_at", String(Date.now())));
  await n.page.goto("/login");
  await n.page.getByLabel(T.auth.email).fill(MEREDITH.email);
  await n.page.getByLabel(T.auth.password).fill(PASSWORD);
  const sent = Date.now();
  await n.page.getByRole("button", { name: T.auth.login.submit, exact: true }).click();
  await enterLoginCode(n.page, MEREDITH.email, sent);
  await closeWelcome(n.page);
  await tab(n.page, "patients");
  const addLink = n.page.getByRole("link", { name: T.devices.titles.add });
  await expect(addLink).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "newphone-patients", addLink);
  await addLink.click();
  await expect(n.page.getByRole("img", { name: T.devices.add.qrLabel })).toBeVisible();
  await shot(n.page, "newphone-qr", n.page.getByLabel(T.devices.add.codeLabel));

  // Start Over (lost every device): the screen and the emailed-code step; no code is typed, so nothing changes.
  const startOverLink = n.page.getByRole("link", { name: T.devices.titles.startOver });
  await startOverLink.click();
  await expect(n.page.getByRole("heading", { name: T.devices.titles.startOver })).toBeVisible();
  await shot(n.page, "start-over", n.page.getByRole("button", { name: T.devices.titles.startOver }));
  await n.page.getByRole("button", { name: T.devices.titles.startOver }).click();
  await n.page.getByRole("dialog", { name: T.devices.startOver.confirmTitle }).getByRole("button", { name: T.devices.titles.startOver }).click();
  await expect(n.page.getByLabel(T.devices.startOver.code)).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "start-over-code", n.page.getByLabel(T.devices.startOver.code));
  await n.page.getByRole("link", { name: T.devices.titles.add }).click();
  await expect(n.page.getByRole("img", { name: T.devices.add.qrLabel })).toBeVisible();
  const code = (await n.page.getByLabel(T.devices.add.codeLabel).innerText()).trim();

  // The first phone: Account Settings → My Devices → Approve a Device.
  await m.page.goto("/account/devices");
  await expect(m.page.getByRole("heading", { name: T.settings.rows.myDevices })).toBeVisible();
  await m.page.getByRole("link", { name: T.devices.titles.approve }).click();
  await expect(m.page.getByRole("heading", { name: T.devices.titles.approve })).toBeVisible();
  await shot(m.page, "approve-start");
  await m.page.getByRole("button", { name: T.devices.approve.type }).click();
  await m.page.getByLabel(T.devices.approve.codeLabel).fill(code);
  await m.page.getByRole("button", { name: T.devices.approve.next }).click();
  const confirm = m.page.getByRole("dialog", { name: like(T.devices.approve.confirmTitle("§")) });
  await expect(confirm).toBeVisible();
  await shot(m.page, "approve-confirm", confirm.getByRole("button", { name: T.devices.approve.add, exact: true }));
  await confirm.getByRole("button", { name: T.devices.approve.add, exact: true }).click();
  await expect(m.page.locator("p[role=status]")).toContainText(T.devices.approve.added("").trim());

  // The new phone moves on by itself, and shows the names.
  await expect(n.page.locator("p[role=status]")).toContainText(T.devices.add.added, { timeout: 20_000 });
  await shot(n.page, "newphone-added");
  await n.page.goto("/patients");
  await expect(n.page.getByText(PATIENTS.denny.name)).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "newphone-names");

  // My Devices with both phones; removing one (asked, not done).
  await m.page.goto("/account/devices");
  const list = m.page.getByRole("list", { name: T.devices.list.label });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const other = list.getByRole("listitem").filter({ hasNot: m.page.getByText(T.settings.rows.thisDevice) });
  await shot(m.page, "devices-two", [other.getByRole("button", { name: like(T.devices.list.renameWho("§")) }), other.getByRole("button", { name: like(T.devices.list.removeWho("§")) })]);
  await other.getByRole("button", { name: like(T.devices.list.removeWho("§")) }).click();
  await shot(m.page, "devices-remove");
  await m.page.getByRole("dialog", { name: like(T.devices.list.removeTitle("§")) }).getByRole("button", { name: T.common.cancel, exact: true }).click();
  await n.context.close();

  // Notifications (N1): in the installed app. The picture's phone acts as the Home Screen app.
  const d = { context: m.context, page: null as unknown as Awaited<ReturnType<typeof m.context.newPage>> };
  // Headless Chrome answers "denied" for notifications; a real phone that hasn't been asked says "default".
  await d.context.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { get: () => true });
    Object.defineProperty(Notification, "permission", { get: () => "default" });
  });
  d.page = await d.context.newPage();
  await d.page.goto("/account/device");
  const notifications = d.page.getByRole("switch", { name: T.push.row });
  await expect(notifications).toBeVisible();
  await shot(d.page, "device-notifications", notifications);
});
