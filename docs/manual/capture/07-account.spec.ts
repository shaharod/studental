/**
 * Chapter 10: Account Settings, and a new phone. Edit Name, Delete My Account (asked, not done), Remove a partner (asked, not done),
 * Log out of all devices (asked, not done), Remove this device (asked, not done). Then Meredith
 * logs in on a new phone: codes only until she adds the phone with her recovery key. Last: the
 * Notifications switch on This Device, as in the installed app.
 */
import { expect, test } from "@playwright/test";
import { MEREDITH, PASSWORD, PATIENTS, closeWelcome, phone, readKey, shot, tab } from "./helpers";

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

  await m.page.goto("/account/sync");
  await m.page.getByRole("button", { name: "Remove this device" }).click();
  await shot(m.page, "sync-remove");
  await m.page.getByRole("dialog", { name: "Remove This Device?" }).getByRole("button", { name: "Cancel", exact: true }).click();

  // A new phone: log in, the names show as codes until the phone has the recovery key.
  const n = await phone(browser, MEREDITH, true);
  await n.context.addInitScript(() => localStorage.setItem("sd_install_banner_snoozed_at", String(Date.now())));
  await n.page.goto("/login");
  await n.page.getByLabel("Email").fill(MEREDITH.email);
  await n.page.getByLabel("Password").fill(PASSWORD);
  await n.page.getByRole("button", { name: "Log in" }).click();
  await closeWelcome(n.page);
  await tab(n.page, "My Patients");
  await shot(n.page, "newphone-patients");
  await n.page.goto("/account/sync");
  await expect(n.page.getByRole("button", { name: "Add this device" })).toBeVisible();
  await shot(n.page, "newphone-sync", n.page.getByRole("button", { name: "Add this device" }));
  await n.page.getByRole("button", { name: "Add this device" }).click();
  const add = n.page.getByRole("dialog", { name: "Add This Device" });
  await add.getByLabel("Recovery key").fill(readKey());
  await shot(n.page, "newphone-key", add.getByRole("button", { name: "Add this device" }));
  await add.getByRole("button", { name: "Add this device" }).click();
  await expect(n.page.getByText(/This device is added/)).toBeVisible();
  await shot(n.page, "newphone-added");
  await n.page.goto("/patients");
  await expect(n.page.getByText(PATIENTS.denny.name)).toBeVisible();
  await shot(n.page, "newphone-names");

  // Notifications (N1): in the installed app. The picture's phone acts as the Home Screen app.
  const d = await phone(browser, MEREDITH);
  // Headless Chrome answers "denied" for notifications; a real phone that hasn't been asked says "default".
  await d.context.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { get: () => true });
    Object.defineProperty(Notification, "permission", { get: () => "default" });
  });
  await d.page.goto("/account/device");
  const notifications = d.page.getByRole("switch", { name: "Notifications" });
  await expect(notifications).toBeVisible();
  await shot(d.page, "device-notifications", notifications);
});
