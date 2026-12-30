/**
 * Courses (stage D1): add a course and requirements, log procedures, watch the progress,
 * delete a log, archive and delete the course. Courses are personal: a second account sees nothing.
 */
import { expect, test, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

async function signUp(page: Page, name: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`courses-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: "Courses", exact: true })).toBeVisible();
}

async function addRequirement(page: Page, procedure: string, count: number, countsAs: "Main" | "Assistant" | "Either") {
  await page.getByRole("button", { name: "+ Add Requirement" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Procedure").fill(procedure);
  await dialog.getByLabel("How many").fill(String(count));
  await dialog.getByRole("button", { name: countsAs, exact: true }).click();
  await dialog.getByRole("button", { name: "Add Requirement" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Requirement added.");
}

async function log(page: Page, procedure: string, role?: "Main" | "Assistant") {
  await page.getByRole("button", { name: `Log ${procedure}` }).click();
  const dialog = page.getByRole("dialog");
  if (role) await dialog.getByRole("button", { name: role, exact: true }).click();
  await dialog.getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`Logged: ${procedure}.`);
}

test("courses: requirements, logging, progress, archive, delete; private to me", async ({ page, browser }) => {
  await signUp(page, "Coursey");
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
  await expect(page.getByText("No Courses Yet")).toBeVisible();

  // Add a course: it opens its page.
  await page.getByRole("button", { name: "Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Operative 4");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Operative 4" })).toBeVisible();

  await addRequirement(page, "Composite filling", 2, "Main");
  await addRequirement(page, "Extraction", 3, "Either");
  await expect(page.getByText("5 left", { exact: true })).toBeVisible();

  // Log: main-only shows no role choice; "either" asks.
  await log(page, "Composite filling");
  await log(page, "Composite filling");
  await log(page, "Extraction", "Assistant");
  await expect(page.getByText("2 left", { exact: true })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Composite filling: 2 of 2" })).toHaveAttribute("aria-valuenow", "100");

  // A main-only requirement can't be narrowed... the other way: "either" with an assistant log can't become main-only.
  await page.getByRole("button", { name: "Edit Extraction" }).click({ position: { x: 20, y: 20 } });
  await page.getByRole("dialog").getByRole("button", { name: "Main", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").locator("p[role=alert]")).toContainText("other role");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Delete one logged procedure: from the requirement's "done" list.
  await page.getByRole("button", { name: "Show done Extraction" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete logged Extraction" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Logged procedure deleted.");
  await expect(page.getByText("3 left", { exact: true })).toBeVisible();

  // My Courses shows the total.
  await page.getByRole("link", { name: "Back to My Courses" }).click();
  await expect(page.getByRole("link", { name: /Operative 4/ })).toContainText("2 of 5");

  // A second account (even a partner) sees none of it.
  const other = await browser.newPage();
  await signUp(other, "Stranger");
  await other.goto("/courses");
  await expect(other.getByText("No Courses Yet")).toBeVisible();
  await other.close();

  // Archive: moves to "Archived".
  await page.getByRole("link", { name: /Operative 4/ }).click();
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Course archived.");
  await page.getByRole("link", { name: "Back to My Courses" }).click();
  await expect(page.getByText("No Active Courses")).toBeVisible();
  await page.getByRole("button", { name: "Archived" }).click();

  // Delete: back to an empty list.
  await page.getByRole("link", { name: /Operative 4/ }).click();
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Delete course" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete course" }).click();
  await expect(page.getByText("No Courses Yet")).toBeVisible();
});

test("on a computer, a window opened from the list lies over the open course or screen", async ({ page }) => {
  await signUp(page, "Desky");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/courses");
  const addCourse = async (name: string) => {
    await page.getByRole("button", { name: "Add Course" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Course name").fill(name);
    await dialog.getByRole("button", { name: "Add Course" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };
  await addCourse("Operative 4");
  for (const p of ["Composite filling", "Extraction", "Crown", "Scaling", "Sealant"]) await addRequirement(page, p, 2, "Main");
  // The open course's rows are now where the window goes: a real tap on ✓ must reach it.
  await addCourse("Periodontics");

  // Account Settings has the same two parts: Edit Name opens from its list.
  await page.goto("/account");
  await page.getByRole("button", { name: "Edit name" }).click();
  const top = await page.getByRole("dialog").evaluate((d) => {
    const r = d.getBoundingClientRect();
    const inside = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [r.left + r.width * x, r.top + r.height * y]));
    return inside.every(([x, y]) => d.contains(document.elementFromPoint(x, y)));
  });
  expect(top).toBe(true);
});
