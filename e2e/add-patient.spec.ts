/**
 * Add Patient from My Patients (no appointment needed): the Add icon shows also with no patients;
 * name AND phone are required; the new patient's page opens with the name; "Already in My
 * Patients?" offers to open the one I have.
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("Add Patient from My Patients", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Adder");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`add-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("link", { name: "Patients", exact: true }).click();

  // No patients yet: the Add icon is there, the ⋯ menu (Export) isn't.
  await expect(page.getByText("No Patients Yet")).toBeVisible();
  const add = page.getByRole("button", { name: "Add Patient", exact: true });
  await expect(add).toBeEnabled();
  await expect(page.getByRole("button", { name: "More", exact: true })).toHaveCount(0);

  // Name and phone are both required.
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add Patient" });
  await dialog.getByLabel("Patient name").fill("Jo Wilson");
  await dialog.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(dialog.locator("p[role=alert]")).toHaveText("Please fill in all required fields.");

  // With both: the new patient's page opens, with the name.
  await dialog.getByLabel("Phone").fill("050-5551234");
  await dialog.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${appConfig.patients.codePrefix}`));
  await expect(page.getByRole("heading", { name: "Jo Wilson" })).toBeVisible();

  // Back on My Patients: listed, and a look-alike offers to open her instead.
  await page.goto("/patients");
  await expect(page.getByRole("listitem", { name: /^Patient / })).toHaveCount(1);
  await expect(page.getByText("Jo Wilson")).toBeVisible();
  await page.getByRole("button", { name: "Add Patient", exact: true }).click();
  await dialog.getByLabel("Patient name").fill("Someone Else");
  await dialog.getByLabel("Phone").fill("050-5551234"); // the same phone
  const alike = dialog.getByRole("group", { name: "Already in My Patients?" });
  await expect(alike).toContainText("Jo Wilson");
  await alike.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${appConfig.patients.codePrefix}`));
  await page.goto("/patients");
  await expect(page.getByRole("listitem", { name: /^Patient / })).toHaveCount(1); // nobody new
});
