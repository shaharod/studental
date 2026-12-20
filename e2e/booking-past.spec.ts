/**
 * Past booking requests (M2-F2): in the Inbox's Booking section, under the waiting ones, an archive icon
 * opens the requests that are no longer waiting, newest decision first, with the outcome word.
 * One request approved and one declined in the inbox, one left to expire (its time moved into the
 * past, as supabase/tests/150 does); all three show under Past; tapping one opens that patient.
 *
 * Setup is direct (admin client): an owner, an open slot, three patients each with an open link
 * and one window, and each patient's request made through the database function the public page uses.
 */
import { expect, test, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { db, rand, visitorIp } from "./booking-link-setup";
import { closeWelcome } from "./welcome";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone } = appConfig.calendar;
const { defaultDurationMin } = appConfig.appointment;
/** Far enough ahead that every window is past the shortest notice. */
const DAYS_AHEAD = Math.ceil(appConfig.booking.minNoticeHours / 24) + 1;

test.use({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });

type Made = { title: string; code: string; linkId: string };

/** An owner with one open slot and, per title, a patient whose link has been requested. */
async function setUp(titles: string[]): Promise<{ email: string; made: Made[] }> {
  const admin = db();
  const email = `past-${Date.now()}-${rand()}@test.local`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: "Past Owner" },
  });
  if (error) throw error;
  const userId = created.user.id;
  const { data: ws } = await admin.from("workspaces").select("id").eq("owner_user_id", userId).single();

  const day = DateTime.now().setZone(timeZone).plus({ days: DAYS_AHEAD }).set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  const slotEnd = day.plus({ hours: 2 * titles.length + 1 });
  const { error: ae } = await admin
    .from("availability")
    .insert({ workspace_id: ws!.id, user_id: userId, during: `[${day.toISO()},${slotEnd.toISO()})` });
  if (ae) throw ae;

  const made: Made[] = [];
  for (const [i, title] of titles.entries()) {
    const code = `${appConfig.patients.codePrefix}PAST${Date.now()}${rand()}${i}`;
    const { data: patient, error: pe } = await admin
      .from("patients")
      .insert({ workspace_id: ws!.id, owner_user_id: userId, code })
      .select("id")
      .single();
    if (pe) throw pe;
    const start = day.plus({ hours: 1 + 2 * i });
    const end = start.plus({ minutes: defaultDurationMin });
    const token = randomBytes(appConfig.booking.tokenBytes).toString("base64url");
    const { data: link, error: le } = await admin
      .from("booking_links")
      .insert({
        workspace_id: ws!.id,
        owner_user_id: userId,
        patient_id: patient!.id,
        title,
        duration_min: defaultDurationMin,
        date_from: start.toISODate(),
        date_to: start.toISODate(),
        token,
      })
      .select("id")
      .single();
    if (le) throw le;
    const { error: we } = await admin.from("booking_link_windows").insert({ link_id: link!.id, during: `[${start.toISO()},${end.toISO()})` });
    if (we) throw we;
    const r = await admin.rpc("public_request_booking", { p_token: token, p_start: start.toISO() });
    expect(r.error).toBeNull();
    expect(r.data).toBe("ok");
    made.push({ title, code, linkId: link!.id });
  }
  return { email, made };
}

/** Moves a waiting request's time into the past, so the next read records it as Expired. */
async function letExpire(linkId: string) {
  const admin = db();
  const { data: appt, error } = await admin
    .from("appointments")
    .select("id, starts_at, ends_at")
    .eq("booking_link_id", linkId)
    .eq("status", "requested")
    .single();
  if (error) throw error;
  const back = (iso: string) => DateTime.fromISO(iso).minus({ days: DAYS_AHEAD + 5 }).toISO();
  const { error: ue } = await admin
    .from("appointments")
    .update({ starts_at: back(appt.starts_at), ends_at: back(appt.ends_at) })
    .eq("id", appt.id);
  if (ue) throw ue;
}

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await closeWelcome(page);
}

/** In the open inbox: tap the waiting request, decide, close the reply (back to the list). */
async function decide(page: Page, m: Made, choice: "Approve" | "Decline") {
  await page.getByRole("dialog", { name: "Inbox" }).getByRole("button", { name: new RegExp(`^${m.title} · `) }).click();
  const box = page.getByRole("dialog", { name: `Booking Request · ${m.title}` });
  await box.getByRole("button", { name: choice }).click();
  await expect(box.getByRole("status")).toContainText(choice === "Approve" ? "Approved." : "Declined.");
  await box.getByRole("button", { name: "Done" }).click();
}

test("past requests: approved, declined and expired show under Past; tapping one opens the patient", async ({ page }) => {
  const { email, made } = await setUp(["Filling", "Crown", "Scaling"]);
  const [approved, declined, expired] = made;
  await letExpire(expired.linkId);
  await logIn(page, email);

  // Two still wait (the expired one no longer counts); nothing is past yet except the lapsed one.
  await page.getByRole("button", { name: "Inbox: 2" }).click();
  const list = page.getByRole("dialog", { name: "Inbox" });
  const past = list.getByRole("region", { name: "Past", exact: true });
  // The archive is closed until its icon is tapped; under the icon, how long it keeps them.
  await expect(list.getByRole("region", { name: "Booking" }).getByText(`Archive · saved for ${appConfig.booking.pastKeepDays} days`)).toBeVisible();
  await expect(past).toHaveCount(0);
  await list.getByRole("button", { name: "Past requests" }).click();
  await expect(past.getByRole("listitem")).toHaveCount(1);
  await expect(past.getByRole("listitem").first()).toContainText(`Scaling · ${expired.code}`);
  await expect(past.getByRole("listitem").first()).toContainText("Expired");

  // Approve one, decline one: each moves from waiting to Past right away, newest decision first.
  await decide(page, approved, "Approve");
  await expect(past.getByRole("listitem")).toHaveCount(2);
  await decide(page, declined, "Decline");
  await expect(past.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("region", { name: "Booking" }).getByText("Nothing new")).toBeVisible();
  const rows = past.getByRole("listitem");
  await expect(rows.nth(0)).toContainText(`Crown · ${declined.code}`);
  await expect(rows.nth(0)).toContainText("Declined");
  await expect(rows.nth(1)).toContainText(`Filling · ${approved.code}`);
  await expect(rows.nth(1)).toContainText("Approved");
  await expect(rows.nth(2)).toContainText("Expired");
  await expect(page.getByRole("button", { name: "Inbox", exact: true })).toBeVisible(); // count only for waiting

  // Tap one: the dialog closes and the patient's page opens.
  await rows.nth(1).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/patients/${approved.code}$`));
  await expect(list).toHaveCount(0);
});
