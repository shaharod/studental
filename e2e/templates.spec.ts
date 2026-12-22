/**
 * Week templates (M2-D), on Edit Free Time: make a template with two rows, edit it, apply it to two
 * weeks, see the slots on the calendar, remove one date (only that date changes), delete the
 * template (the slots stay).
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt, weekStart } = appConfig.calendar;
const rand = () => Math.floor(Math.random() * 250) + 1;
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** "HH:MM", `hours` after the time the calendar opens at. */
const at = (hours: number) => DateTime.fromFormat(openAt, "HH:mm").plus({ hours }).toFormat("HH:mm");
/** Two weekdays a day apart from the week's first day: the first row, and the second. */
const DAY1 = weekStart;
const DAY2 = (weekStart + 2) % 7;

/** The first day of next week, and 13 days later: two whole weeks, all in the future. */
const today = DateTime.now().setZone(timeZone).startOf("day");
const from = today.plus({ days: ((weekStart - (today.weekday % 7) + 7) % 7) || 7 });
const to = from.plus({ days: 13 });

async function signUp(page: Page) {
  const email = `templ-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Tess");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Tess!$/ })).toBeVisible();
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  return email;
}

/** My open slots in the database, as local "yyyy-MM-dd HH:mm–HH:mm", sorted. */
async function mySlots(email: string): Promise<string[]> {
  const admin = db();
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const id = users!.users.find((u) => u.email === email)!.id;
  const { data, error } = await admin.from("availability").select("during").eq("user_id", id);
  expect(error).toBeNull();
  return data!
    .map((r) => {
      const [s, e] = (r.during as string).slice(1, -1).split(",").map((x) => DateTime.fromSQL(x.replaceAll('"', "")).setZone(timeZone));
      return `${s.toFormat("yyyy-MM-dd HH:mm")}–${e.toFormat("HH:mm")}`;
    })
    .sort();
}

/** The local dates of DAY1 / DAY2 in the two weeks. */
const dateOf = (week: number, day: number) => from.plus({ days: week * 7 + ((day - weekStart + 7) % 7) }).toFormat("yyyy-MM-dd");

test("week templates: make, edit, apply, remove one date, delete", async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  const list = page.getByRole("dialog", { name: "Templates" });
  await expect(list.getByText("A template is a week of open slots", { exact: false })).toBeVisible();

  // New Template: two rows (DAY1 1–2 h after the calendar opens, DAY2 2–3 h).
  await list.getByRole("button", { name: "New Template" }).click();
  const editor = page.getByRole("dialog", { name: "New Template" });
  await editor.getByLabel("Name").fill("Semester A");
  // Saving with no rows says so.
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.locator("p[role=alert]")).toHaveText("Add at least one row.");
  await editor.getByRole("button", { name: "Add Row" }).click();
  const row1 = editor.getByRole("listitem", { name: "Row 1" });
  await row1.getByLabel("Day").selectOption(String(DAY1));
  await row1.getByLabel("From", { exact: true }).fill(at(1));
  await row1.getByLabel("To", { exact: true }).fill(at(2));
  await editor.getByRole("button", { name: "Add Row" }).click();
  const row2 = editor.getByRole("listitem", { name: "Row 2" });
  await row2.getByLabel("Day").selectOption(String(DAY2));
  await row2.getByLabel("From", { exact: true }).fill(at(2));
  await row2.getByLabel("To", { exact: true }).fill(at(3));
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(list.locator("p[role=status]")).toHaveText("Semester A saved.");
  await expect(list.getByRole("listitem", { name: "Semester A" })).toBeVisible();

  // Edit: a new name, and the second row an hour longer. An overlap is refused first.
  await list.getByRole("button", { name: "Edit Semester A" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Template" });
  await edit.getByLabel("Name").fill("Semester B");
  const e2 = edit.getByRole("listitem", { name: "Row 2" });
  await e2.getByLabel("Day").selectOption(String(DAY1));
  await e2.getByLabel("From", { exact: true }).fill(at(1));
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit.locator("p[role=alert]")).toContainText("Two rows overlap");
  await e2.getByLabel("Day").selectOption(String(DAY2));
  await e2.getByLabel("From", { exact: true }).fill(at(2));
  await e2.getByLabel("To", { exact: true }).fill(at(4));
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(list.locator("p[role=status]")).toHaveText("Template saved.");
  const item = list.getByRole("listitem", { name: "Semester B" });
  await expect(item).toContainText(`${at(2)}–${at(4)}`);

  // Apply to two weeks: 2 rows × 2 weeks.
  await item.getByRole("button", { name: "Apply" }).click();
  const apply = page.getByRole("dialog", { name: "Apply Template" });
  await apply.getByLabel("From", { exact: true }).fill(from.toFormat("yyyy-MM-dd"));
  await apply.getByLabel("To", { exact: true }).fill(to.toFormat("yyyy-MM-dd"));
  await apply.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("4 slots added.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const four = [
    `${dateOf(0, DAY1)} ${at(1)}–${at(2)}`,
    `${dateOf(0, DAY2)} ${at(2)}–${at(4)}`,
    `${dateOf(1, DAY1)} ${at(1)}–${at(2)}`,
    `${dateOf(1, DAY2)} ${at(2)}–${at(4)}`,
  ].sort();
  expect(await mySlots(email)).toEqual(four);

  // On the calendar (Day view, the first DAY1): one open slot that day. Remove it.
  await page.getByRole("button", { name: "Day", exact: true }).click();
  const days = Math.round(from.diff(today, "days").days);
  for (let i = 0; i < days; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".sd-free-block")).toHaveCount(1); // the days beside it have none
  await page.locator(".sd-free-block").click();
  const slot = page.getByRole("dialog", { name: "My Open Slot" });
  await expect(slot.getByLabel("From", { exact: true })).toHaveValue(at(1));
  await slot.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot removed.");
  expect(await mySlots(email)).toEqual(four.filter((s) => !s.startsWith(dateOf(0, DAY1))));

  // Delete the template: the slots it filled in stay.
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await list.getByRole("button", { name: "Delete Semester B" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete Template?" });
  await expect(confirm).toContainText("Delete Semester B? Slots it already filled in stay.");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(list.locator("p[role=status]")).toHaveText("Semester B deleted.");
  await expect(list.getByText("A template is a week of open slots", { exact: false })).toBeVisible();
  expect(await mySlots(email)).toHaveLength(3);
});
