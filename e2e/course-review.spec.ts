/**
 * Courses D2: past appointments wait for review under a course (Count | Skip), an optional
 * Course on the booking, "Other procedures", and "This Week".
 * The app can't book in the past, so the test books tomorrow and moves the appointments back
 * a week straight in the database.
 */
import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { addNewPatient } from "./booking";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

/** A random letters-only word (unique enough for a test user's name). */
const letters = () => Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Tomorrow, `steps` grid steps after the time the calendar opens at. */
function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

async function fillTimes(page: Page, from: number, to: number) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(slot(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(slot(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(slot(to).time);
}

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function book(page: Page, from: number, procedure: string, course?: string) {
  await page.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(page, from, from + HOUR);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Procedure").fill(procedure);
  await addNewPatient(page);
  if (course) {
    await dialog.getByRole("button", { name: "+ Add Course" }).click();
    await dialog.getByLabel("Course (optional)").selectOption({ label: course });
  }
  await dialog.getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Booked");
}

test("past appointments wait for review under a course: count, skip, other procedures, this week", async ({ page }) => {
  const name = `Reviewer${letters()}`; // names are letters only (migration 27)
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`review-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // Two courses, each with a requirement.
  for (const [course, procedure] of [["Operative", "Composite filling"], ["Perio", "Scaling"]]) {
    await page.getByRole("link", { name: "Courses", exact: true }).click();
    await page.getByRole("button", { name: "+ Add Course" }).click();
    await page.getByRole("dialog").getByLabel("Course name").fill(course);
    await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
    await expect(page.getByRole("heading", { name: course })).toBeVisible();
    await page.getByRole("button", { name: "+ Add Requirement" }).click();
    await page.getByRole("dialog").getByLabel("Procedure").fill(procedure);
    await page.getByRole("dialog").getByLabel("How many").fill("3");
    await page.getByRole("dialog").getByRole("button", { name: "Add Requirement" }).click();
    await expect(page.locator("p[role=status]")).toHaveText("Requirement added.");
  }

  // Tomorrow: an open slot and four appointments.
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 6 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible();

  await book(page, 0, "composite FILLING"); // matches Operative's requirement (any case)
  await book(page, HOUR, "Checkup"); // matches nothing: "Other procedures" under every course
  await book(page, 2 * HOUR, "Scaling", "Operative"); // linked to Operative: only there, as "other"
  await book(page, 3 * HOUR, "Composite filling", "Operative"); // stays upcoming (for "This Week")

  // Move the first three a week back (into the past).
  const admin = db();
  const { data: me } = await admin.from("profiles").select("user_id").eq("display_name", name).single();
  const { data: mine } = await admin.from("appointments").select("id, starts_at, ends_at").eq("owner_user_id", me!.user_id).order("starts_at");
  const week = 7 * 24 * 3600 * 1000;
  for (const a of mine!.slice(0, 3)) {
    const { error } = await admin
      .from("appointments")
      .update({
        starts_at: new Date(Date.parse(a.starts_at) - week).toISOString(),
        ends_at: new Date(Date.parse(a.ends_at) - week).toISOString(),
      })
      .eq("id", a.id);
    expect(error).toBeNull();
  }

  // Home shows the same numbers on its course rows.
  await page.getByRole("link", { name: "Home", exact: true }).click();
  const home = page.getByRole("region", { name: "My Courses" });
  await expect(home.getByRole("link", { name: /Operative/ })).toContainText("3 to review");
  await expect(home.getByRole("link", { name: /Perio/ })).toContainText("1 to review");

  // My Courses: Operative has 3 to review (filling, checkup, linked scaling); Perio 1 (checkup).
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await expect(page.getByRole("link", { name: /Operative/ })).toContainText("3 to review");
  await expect(page.getByRole("link", { name: /Perio/ })).toContainText("1 to review");

  // Count the filling under its requirement.
  await page.getByRole("link", { name: /Operative/ }).click();
  await page.getByRole("button", { name: "1 to review ›" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Count / }).click();
  await expect(page.getByRole("dialog").getByText("All reviewed.")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Review saved.");
  await expect(page.getByText("1 of 3 done · 2 left")).toBeVisible();

  // "1 done ›": the counted appointment, with its time; tapping it opens it on the calendar.
  await page.getByRole("button", { name: "Show done Composite filling" }).click();
  const done = page.getByRole("dialog");
  await expect(done.getByRole("heading", { name: "Composite filling" })).toBeVisible();
  await expect(done.getByRole("listitem")).toHaveCount(1);
  await done.getByRole("link", { name: /^Show in calendar/ }).click();
  const box = page.getByRole("dialog");
  await expect(box.getByRole("link", { name: "Back to course" })).toBeVisible();
  await expect(box).toContainText("composite FILLING");
  await box.getByRole("link", { name: "Back to course" }).click();
  await expect(page.getByRole("heading", { name: "Operative" })).toBeVisible();

  // "This Week": the upcoming filling linked here, when tomorrow is still this week.
  const tomorrow = DateTime.now().setZone(timeZone).plus({ days: 1 });
  if (tomorrow.weekday % 7 !== appConfig.calendar.weekStart) {
    await expect(page.getByRole("heading", { name: /This Week/ })).toBeVisible();
  }

  // Other procedures: the checkup and the linked scaling. Count the scaling towards the filling, skip the checkup.
  await page.getByRole("button", { name: /Other procedures/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  await dialog.getByLabel(/^Requirement for Scaling/).selectOption({ label: "Composite filling" });
  await dialog.getByRole("button", { name: /^Count Scaling/ }).click();
  await dialog.getByRole("button", { name: /^Skip Checkup/ }).click();
  await expect(dialog.getByText("All reviewed.")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("2 of 3 done · 1 left")).toBeVisible();
  await expect(page.getByRole("button", { name: /Other procedures/ })).toHaveCount(0);

  // Deleting a counted log (from the "done" list) sends its appointment back to review.
  await page.getByRole("button", { name: "Show done Composite filling" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete logged Composite filling" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("goes back to review");
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Logged procedure deleted.");
  // Back on the "done" list (one entry left there).
  await expect(page.getByRole("dialog", { name: "Composite filling" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(/1 to review ›|Other procedures/).first()).toBeVisible();

  // The skipped checkup is gone from Perio too.
  await page.getByRole("link", { name: "Back to My Courses" }).click();
  await expect(page.getByRole("link", { name: /Perio/ })).not.toContainText("to review");
});
