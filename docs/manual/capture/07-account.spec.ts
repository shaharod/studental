/**
 * Chapter 10: Account Settings, and a new phone. Edit Name, Remove a partner (asked, not done),
 * Log out of all devices (asked, not done), Remove this device (asked, not done). Then Meredith
 * logs in on a new phone: codes only until she adds the phone with her recovery key.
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
});
