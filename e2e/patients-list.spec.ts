/**
 * My Patients (redesign 2): the filter and the search narrow the list; on computers the list stays next to
 * the chosen patient's page, on phones only one of them shows.
 */
import { expect, test, type Locator } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("My Patients: filter, search, and list + page side by side on computers", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Lister");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`list-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("link", { name: "Patients", exact: true }).click();

  const items = page.getByRole("listitem", { name: /^Patient / });
  for (const [name, phone] of [["Jo Wilson", "050-5551234"], ["Denny Duquette", "050-5559876"]]) {
    await page.getByRole("button", { name: "Add Patient", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Add Patient" });
    await dialog.getByLabel("Patient name").fill(name);
    await dialog.getByLabel("Phone").fill(phone);
    await dialog.getByRole("button", { name: "Add Patient", exact: true }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    // Phone: the page instead of the list.
    await expect(items).toHaveCount(0);
    await page.goto("/patients");
  }
  await expect(items).toHaveCount(2);

  // Nobody has a coming visit; both have a name.
  const choose = async (filter: string) => {
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("menu").or(page.getByRole("group")).getByText(filter, { exact: true }).click();
  };
  await choose("Coming Up");
  await expect(items).toHaveCount(0);
  await choose("All");
  await expect(items).toHaveCount(2);
  const search = page.getByRole("searchbox").or(page.getByRole("textbox")).first();
  await search.fill("denny");
  await expect(items).toHaveCount(1);
  await search.fill("");

  // Computer: nobody chosen, then the list and the page together.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByText("No Patient Selected")).toBeVisible();
  await items.filter({ hasText: "Jo Wilson" }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Jo Wilson" })).toBeVisible();
  await expect(items).toHaveCount(2);

  // A window or menu opened from the list lies over the page next to it.
  const onTop = (l: Locator) =>
    l.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return [0.02, 0.5, 0.98].every((x) => el.contains(document.elementFromPoint(b.x + b.width * x, b.y + b.height / 2)));
    });
  await page.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect.poll(() => onTop(page.getByRole("dialog", { name: "Add Patient" }))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Filter" }).click();
  await expect.poll(() => onTop(page.getByText("No Phone Yet", { exact: true }))).toBe(true);
});
