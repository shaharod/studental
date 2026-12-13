/**
 * Duplicate patients (migration 13): "Find Duplicates" on My Patients (pairs one at a time:
 * Not the same person is remembered; Merge picks the name to keep and moves the appointments),
 * and "Find Similar" on a patient's page (shows marked pairs too, and can undo the mark).
 */
import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, dayStart } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** TOMORROW, `steps` grid steps after the start of the visible day. */
function slot(steps: number) {
  const [h, m] = dayStart.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

async function fillTimes(page: Page, from: number, to: number) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(slot(from).date);
  await dialog.getByLabel("From").fill(slot(from).time);
  await dialog.getByLabel("To").fill(slot(to).time);
}

/** Book a NEW patient tomorrow; answers "No, someone else" if the look-alike box asks. */
async function bookNew(page: Page, from: number, name: string, phone: string) {
  await page.goto("/calendar"); // opens fresh on this week (the last booking left it on tomorrow)
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible();
  await page.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(page, from, from + HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  // "+ Add Patient": name and phone (both required); a look-alike is answered "No, someone else".
  await page.getByRole("button", { name: "+ Add Patient" }).click();
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  await picker.getByLabel("Patient name", { exact: true }).fill(name);
  await picker.getByLabel("Phone", { exact: true }).fill(phone);
  const box = page.getByRole("group", { name: "Already in My Patients?" });
  const add = picker.getByRole("button", { name: "Add Patient", exact: true });
  await add.click();
  // The box may show only once the device's list is in: then answer and add again.
  await expect(async () => {
    if (await box.isVisible()) {
      await box.getByRole("button", { name: "No, someone else" }).click();
      await add.click();
    }
    await expect(picker).toBeHidden({ timeout: 500 });
  }).toPass();
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await expect(page.getByRole("dialog")).toBeHidden();
}

test("Find Duplicates and Find Similar: not the same, undo, merge", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Duper");
  await page.getByLabel("Email").fill(`dup-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Open slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 4 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Three patients: April, "April Kepnerr" (a typo of her), and Teddy, who shares April's phone.
  const phone = "050-5550001";
  await bookNew(page, 0, "April Kepner", phone);
  await bookNew(page, HOUR, "April Kepnerr", "050-5550002"); // a different phone
  await bookNew(page, 2 * HOUR, "Teddy Altman", phone);

  // Find Duplicates: two pairs, the same phone first.
  await page.getByRole("link", { name: "My Patients", exact: true }).click();
  await page.getByRole("button", { name: "Find Duplicates" }).click();
  const dialog = page.getByRole("dialog", { name: "Find Duplicates" });
  await expect(dialog).toContainText("2 pairs to check.");
  const pair = dialog.getByRole("group", { name: "Look-alike patients" });
  await expect(pair).toContainText("Same phone");
  await expect(pair).toContainText("Teddy Altman");
  await expect(pair).toContainText("1 upcoming · 0 past");
  await pair.getByRole("button", { name: "Not the same person" }).click();

  // The typo pair: merge, keeping the spelling "April Kepner".
  await expect(dialog).toContainText("1 pair to check.");
  await expect(pair).toContainText("Similar name");
  await pair.getByRole("button", { name: "Merge…" }).click();
  const merge = dialog.getByRole("group", { name: "Merge patients" });
  await merge.getByRole("radio", { name: "April Kepner", exact: true }).check();
  await merge.getByRole("radio", { name: phone, exact: true }).check(); // keep 050-5550001, so April still shares Teddy's phone
  await expect(merge).toContainText("1 appointment moves");
  await expect(merge).toContainText("This can't be undone.");
  await merge.getByRole("button", { name: "Merge patients" }).click();
  await expect(dialog.locator("p[role=status]")).toContainText("Merged into");
  await expect(dialog).toContainText("That's all for now."); // the marked pair doesn't come back
  await dialog.getByText("Close", { exact: true }).click();

  // Two patients left; April has both appointments.
  await expect(page.getByRole("listitem", { name: /^Patient / })).toHaveCount(2);
  await expect(page.getByText("April Kepnerr", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: /April Kepner/ }).click();
  await expect(page.getByRole("heading", { name: /^Upcoming\s*2$/ })).toBeVisible();

  // Find Similar on April's page shows Teddy, marked "not the same"; undo the mark.
  await page.getByRole("button", { name: "Find Similar" }).click();
  const similar = page.getByRole("dialog", { name: "Find Similar" });
  await expect(similar).toContainText("Same phone · You said: not the same");
  await similar.getByRole("button", { name: /Teddy Altman/ }).click();
  await similar.getByRole("button", { name: "Undo “not the same”" }).click();
  await expect(similar.getByRole("button", { name: /Teddy Altman/ })).toBeVisible();
  await expect(similar).not.toContainText("You said: not the same");
  await similar.getByRole("button", { name: "Close" }).click();

  // So Find Duplicates shows that pair again.
  await page.getByRole("link", { name: "Back to My Patients" }).click();
  await page.getByRole("button", { name: "Find Duplicates" }).click();
  await expect(dialog).toContainText("1 pair to check.");
  await expect(pair).toContainText("Teddy Altman");
});
