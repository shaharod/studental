/**
 * Home screen (stage C): my active courses under Today, with progress and what's still needed.
 * (Today's appointments: patient-page.spec.ts, "Home: with nothing today…".)
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

const { namesOn } = appConfig.patients;
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("Home: my courses as a checklist or rings, with what's still to do", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Homer");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`home-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  const courses = page.getByRole("region", { name: "Ongoing Courses" });
  await expect(courses).toContainText("No Courses Yet");
  await courses.getByRole("link", { name: "Add a course" }).click();

  await page.getByRole("button", { name: "Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Periodontics");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Periodontics" })).toBeVisible();
  for (const [procedure, count] of [["Scaling", 3], ["Root planing", 2]] as const) {
    await page.getByRole("button", { name: "+ Add Requirement" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Procedure").fill(procedure);
    await dialog.getByLabel("How many").fill(String(count));
    await dialog.getByRole("button", { name: "Main", exact: true }).click();
    await dialog.getByRole("button", { name: "Add Requirement" }).click();
    await expect(page.locator("p[role=status]")).toHaveText("Requirement added.");
  }
  await page.getByRole("button", { name: "Log Scaling" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Logged: Scaling.");

  await page.getByRole("link", { name: "Home", exact: true }).click();
  const row = courses.getByRole("link", { name: /Periodontics/ });
  await expect(row).toContainText("1 of 5");
  await expect(row).toContainText("2 Scalings");
  await expect(row).toContainText("2 Root planings");
  // The other view: rings, with what's left. The choice is the account's, so it stays.
  const saved = page.waitForResponse((r) => (r.request().postData() ?? "").includes("homeCoursesView") && r.ok());
  await courses.getByRole("button", { name: "Progress" }).click();
  await expect(row).toContainText("4 to go");
  await saved;
  await page.reload();
  await expect(row).toContainText("4 to go");
  // A tapped link waits for the server calls every fresh page load makes (device key, patients, Inbox).
  await page.waitForLoadState("networkidle");
  await expect(row.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
  await row.click();
  await expect(page.getByRole("heading", { name: "Periodontics" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Home" }).click(); // opened from Home: back goes Home
  await expect(courses).toBeVisible();

  // Finish Setting Up: "Add Your Courses" is done, so it doesn't show; × hides a tip for good.
  const setup = page.getByRole("region", { name: "Finish Setting Up" });
  await expect(setup).not.toContainText("Add Your Courses");
  await expect(setup).toContainText("Invite Your Partner");
  const hidden = page.waitForResponse((r) => (r.request().postData() ?? "").includes("invitePartner") && r.ok());
  await setup.getByRole("button", { name: "Hide this tip: Invite Your Partner" }).click();
  await expect(setup).not.toContainText("Invite Your Partner");
  await hidden;
  await page.reload();
  await expect(setup).toContainText("Install the App");
  await expect(setup).not.toContainText("Invite Your Partner");

  // "1 of 5 done" opens the full list in Account Settings: the closed step is there, and can go back to Home.
  await page.waitForLoadState("networkidle");
  await setup.getByRole("link", { name: namesOn ? "1 of 5 done" : "1 of 4 done" }).click();
  await expect(page.getByRole("heading", { name: "Finish Setting Up", level: 1 })).toBeVisible();
  const invite = page.getByRole("listitem").filter({ hasText: "Invite Your Partner" });
  await expect(invite).toContainText("Hidden from Home");
  await expect(page.getByRole("listitem").filter({ hasText: "Add Your Courses" })).toHaveCount(0); // done
  const shown = page.waitForResponse((r) => (r.request().postData() ?? "").includes("invitePartner") && r.ok());
  await invite.getByRole("button", { name: "Show on Home: Invite Your Partner" }).click();
  await shown;
  await expect(invite).not.toContainText("Hidden from Home");
  await expect(invite.getByRole("link")).toHaveAttribute("href", /^\/account\/partners/);

  // The second device's step is there only while patient names are on. Its × is saved in another place: the same way back.
  const device = page.getByRole("listitem").filter({ hasText: "Add a Second Device" });
  await page.waitForLoadState("networkidle");
  await page.goto("/");
  await expect(setup).toContainText("Invite Your Partner");
  if (namesOn) {
    const closed = page.waitForResponse((r) => (r.request().postData() ?? "").includes("never") && r.ok());
    await setup.getByRole("button", { name: "Hide this tip: Add a Second Device" }).click();
    await closed;
  } else await expect(setup).not.toContainText("Add a Second Device");

  // Hide: the whole section leaves Home, until its switch in Account Settings is on again.
  const off = page.waitForResponse((r) => (r.request().postData() ?? "").includes("section") && r.ok());
  await setup.getByRole("button", { name: "Hide Finish Setting Up" }).click();
  await expect(setup).toHaveCount(0);
  await off;
  await page.goto("/account");
  await page.getByRole("link", { name: "Finish Setting Up" }).click();
  const show = page.getByRole("switch", { name: "Show on Home" });
  await expect(show).toHaveAttribute("aria-checked", "false");
  if (namesOn) {
    await expect(device).toContainText("Hidden from Home");
    await device.getByRole("button", { name: "Show on Home: Add a Second Device" }).click();
    await expect(device).not.toContainText("Hidden from Home");
  } else await expect(device).toHaveCount(0);
  await expect(show).toBeEnabled();
  await show.click();
  await expect(show).toHaveAttribute("aria-checked", "true");
  await expect(show).toBeEnabled(); // saved
  await page.goto("/");
  if (namesOn) await expect(setup).toContainText("Add a Second Device");
  await expect(setup).toContainText("Invite Your Partner");
});

test("Home: a browser that can't show notifications says to install the app, with no button for it", async ({ page }) => {
  // Like an iPhone's browser outside the installed app.
  await page.addInitScript(() => delete (window as { PushManager?: unknown }).PushManager);
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Homer");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`home2-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  const step = page.getByRole("region", { name: "Finish Setting Up" }).getByRole("listitem").filter({ hasText: "Turn On Notifications" });
  await expect(step).toContainText("Install the app to turn this on.");
  await expect(step.getByRole("button")).toHaveCount(1); // only its ×
});

test("Finish Setting Up: a page opened earlier can't undo Hide; a change that isn't saved goes back", async ({ page, context }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Homer");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`home3-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  const setupOn = (p: typeof page) => p.getByRole("region", { name: "Finish Setting Up" });
  await expect(setupOn(page)).toContainText("Invite Your Partner");
  const old = await context.newPage();
  await old.goto("/");
  await expect(setupOn(old)).toContainText("Invite Your Partner");

  // Hidden here; the other page still shows the section and closes one step.
  const off = page.waitForResponse((r) => (r.request().postData() ?? "").includes("section") && r.ok());
  await setupOn(page).getByRole("button", { name: "Hide Finish Setting Up" }).click();
  await off;
  const closed = old.waitForResponse((r) => (r.request().postData() ?? "").includes("invitePartner") && r.ok());
  await setupOn(old).getByRole("button", { name: "Hide this tip: Invite Your Partner" }).click();
  await closed;
  // The old page hears about Hide with its own answer, without a reload.
  await expect(setupOn(old)).toHaveCount(0);

  // Both choices are kept.
  await page.goto("/account/setup");
  const show = page.getByRole("switch", { name: "Show on Home" });
  await expect(show).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("listitem").filter({ hasText: "Invite Your Partner" })).toContainText("Hidden from Home");

  // Not saved (the server can't be reached): the switch goes back, both ways.
  const failed = page.getByRole("alert").filter({ hasText: "Couldn't save." });
  const breakSaving = () => page.route("**/account/setup", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
  await page.waitForLoadState("networkidle");
  await breakSaving();
  await show.click();
  await expect(failed).toBeVisible();
  await expect(show).toHaveAttribute("aria-checked", "false");
  await page.unroute("**/account/setup");
  await show.click();
  await expect(show).toHaveAttribute("aria-checked", "true");
  await expect(show).toBeEnabled(); // saved
  await page.waitForLoadState("networkidle");
  await breakSaving();
  await show.click();
  await expect(failed).toBeVisible();
  await expect(show).toHaveAttribute("aria-checked", "true");
});
