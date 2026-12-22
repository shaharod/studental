/**
 * Home screen (stage C): my active courses under Today, with progress and what's still needed.
 * (Today's appointments: patient-page.spec.ts, "Home: with nothing today…".)
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("Home: my courses with progress and what's still needed", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Homer");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`home-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  const courses = page.getByRole("region", { name: "My Courses" });
  await expect(courses).toContainText("No courses yet.");
  await courses.getByRole("link", { name: "Add a course" }).click();

  await page.getByRole("button", { name: "+ Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Periodontics");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Periodontics" })).toBeVisible();
  for (const [procedure, count] of [["Scaling", 3], ["Root planing", 2]] as const) {
    await page.getByRole("button", { name: "+ Add Requirement" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Procedure").fill(procedure);
    await dialog.getByLabel("How many").fill(String(count));
    await dialog.getByText("Main", { exact: true }).click();
    await dialog.getByRole("button", { name: "Add Requirement" }).click();
    await expect(page.locator("p[role=status]")).toHaveText("Requirement added.");
  }
  await page.getByRole("button", { name: "Log Scaling" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Logged: Scaling.");

  await page.getByRole("link", { name: "Home", exact: true }).click();
  const row = courses.getByRole("link", { name: /Periodontics/ });
  await expect(row).toContainText("1 of 5");
  await expect(row).toContainText("Still needed: 2 Scaling, 2 Root planing");
  await expect(row.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
  await row.click();
  await expect(page.getByRole("heading", { name: "Periodontics" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Home" }).click(); // opened from Home: back goes Home
  await expect(courses).toBeVisible();
});
