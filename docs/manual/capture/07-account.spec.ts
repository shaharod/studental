/**
 * Chapter 10: Account Settings, and a new phone. Edit Name, Delete My Account (asked, not done), Remove a partner (asked, not done),
 * Log out of all devices (asked, not done). Then Meredith logs in on a new phone: codes only until her
 * first phone approves it (Add This Device → Approve a Device → type the code). Then My Devices with
 * both phones, and removing one (asked, not done). Last: the Notifications switch on This Device, as in the installed app.
 */
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { MEREDITH, PASSWORD, PATIENTS, LOCAL_DB_CONTAINER, closeWelcome, phone, shot, tab } from "./helpers";
import { logInWithPassword } from "../../../e2e/login-code";

test("account settings and a new phone", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/account");
  await shot(m.page, "account-settings");
  await m.page.getByRole("button", { name: "Edit name" }).click();
  await shot(m.page, "account-name");
  await m.page.getByRole("dialog", { name: "Edit Name" }).getByRole("button", { name: "Cancel", exact: true }).click();

  await m.page.getByRole("button", { name: "Log out of all devices" }).click();
  await shot(m.page, "account-logout-all");
  await m.page.getByRole("dialog", { name: "Log out of all devices?" }).getByRole("button", { name: "Cancel", exact: true }).click();

  // Delete My Account (L3): asked, not done.
  await m.page.getByRole("button", { name: "Delete My Account" }).click();
  const del = m.page.getByRole("dialog", { name: "Delete My Account?" });
  await expect(del.getByRole("button", { name: "Delete Everything" })).toBeVisible();
  await shot(m.page, "account-delete", del.getByLabel("Type DELETE to confirm"));
  await del.getByRole("button", { name: "Cancel", exact: true }).click();

  await m.page.getByRole("link", { name: /^Partners/ }).click();
  await m.page.getByRole("button", { name: "Remove Cristina as Partner" }).click();
  await expect(m.page.getByRole("dialog", { name: "Remove Cristina as Partner?" }).getByRole("button", { name: "Remove" })).toBeEnabled();
  await shot(m.page, "partners-remove");
  await m.page.getByRole("dialog", { name: "Remove Cristina as Partner?" }).getByRole("button", { name: "Cancel", exact: true }).click();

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
  await logInWithPassword(n.page, MEREDITH.email, PASSWORD);
  await closeWelcome(n.page);
  await tab(n.page, "My Patients");
  const addLink = n.page.getByRole("link", { name: "Add This Device" });
  await expect(addLink).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "newphone-patients", addLink);
  await addLink.click();
  await expect(n.page.getByRole("img", { name: "QR code to approve this device" })).toBeVisible();
  await shot(n.page, "newphone-qr", n.page.getByLabel("Device code"));

  // Start Over (lost every device): the screen and the emailed-code step; no code is typed, so nothing changes.
  const startOverLink = n.page.getByRole("link", { name: "Start Over" });
  await startOverLink.click();
  await expect(n.page.getByRole("heading", { name: "Start Over" })).toBeVisible();
  await shot(n.page, "start-over", n.page.getByRole("button", { name: "Start Over" }));
  await n.page.getByRole("button", { name: "Start Over" }).click();
  await n.page.getByRole("dialog", { name: "Start Over?" }).getByRole("button", { name: "Start Over" }).click();
  await expect(n.page.getByLabel("Code")).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "start-over-code", n.page.getByLabel("Code"));
  await n.page.getByRole("link", { name: "Add This Device" }).click();
  await expect(n.page.getByRole("img", { name: "QR code to approve this device" })).toBeVisible();
  const code = (await n.page.getByLabel("Device code").innerText()).trim();

  // The first phone: Account Settings → My Devices → Approve a Device.
  await m.page.goto("/account/devices");
  await expect(m.page.getByRole("heading", { name: "My Devices" })).toBeVisible();
  await m.page.getByRole("link", { name: "Approve a Device" }).click();
  await expect(m.page.getByRole("heading", { name: "Approve a Device" })).toBeVisible();
  await shot(m.page, "approve-start");
  await m.page.getByRole("button", { name: "Type the Code" }).click();
  await m.page.getByLabel("Code on the new device").fill(code);
  await m.page.getByRole("button", { name: "Next" }).click();
  const confirm = m.page.getByRole("dialog", { name: /^Add .+\?$/ });
  await expect(confirm).toBeVisible();
  await shot(m.page, "approve-confirm", confirm.getByRole("button", { name: "Add", exact: true }));
  await confirm.getByRole("button", { name: "Add", exact: true }).click();
  await expect(m.page.locator("p[role=status]")).toContainText("is added");

  // The new phone moves on by itself, and shows the names.
  await expect(n.page.locator("p[role=status]")).toContainText("This device is added", { timeout: 20_000 });
  await shot(n.page, "newphone-added");
  await n.page.goto("/patients");
  await expect(n.page.getByText(PATIENTS.denny.name)).toBeVisible({ timeout: 20_000 });
  await shot(n.page, "newphone-names");

  // My Devices with both phones; removing one (asked, not done).
  await m.page.goto("/account/devices");
  const list = m.page.getByRole("list", { name: "My devices" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const other = list.getByRole("listitem").filter({ hasNot: m.page.getByText("This Device") });
  await shot(m.page, "devices-two", [other.getByRole("button", { name: /^Rename / }), other.getByRole("button", { name: /^Remove / })]);
  await other.getByRole("button", { name: /^Remove / }).click();
  await shot(m.page, "devices-remove");
  await m.page.getByRole("dialog", { name: /^Remove .+\?$/ }).getByRole("button", { name: "Cancel", exact: true }).click();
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
  const notifications = d.page.getByRole("switch", { name: "Notifications" });
  await expect(notifications).toBeVisible();
  await shot(d.page, "device-notifications", notifications);
});
