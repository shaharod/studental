/**
 * The public booking page's gate (src/server/booking/guard.ts) against the real database
 * function public_booking_rate_hit: one visitor gets rateLimit.booking.maxRequests tries per
 * window, then "too many tries"; another visitor is not affected; the database keeps only hashes.
 *
 * Setup is direct (admin client): an owner, a patient and an open link with one window. The test
 * taps Request once in the page (so the real server action is used), then replays that same
 * request, as a script hammering the page would.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, test, type Request } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { bookingRoute } from "../src/lib/app-routes";

process.loadEnvFile(".env.local");

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const rand = () => Math.floor(Math.random() * 250) + 1;
const visitorIp = () => `10.${rand()}.${rand()}.${rand()}`;
const { maxRequests } = appConfig.rateLimit.booking;
const { timeZone } = appConfig.calendar;

async function makeOpenLink(): Promise<string> {
  const admin = db();
  const email = `guard-${Date.now()}-${rand()}@test.local`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password: "Aa1" + "x".repeat(appConfig.auth.passwordMinLength),
    email_confirm: true,
    user_metadata: { display_name: "Guard Owner" },
  });
  if (error) throw error;
  const userId = created.user.id;
  const { data: ws } = await admin.from("workspaces").select("id").eq("owner_user_id", userId).single();
  const { data: patient, error: pe } = await admin
    .from("patients")
    .insert({ workspace_id: ws!.id, owner_user_id: userId, code: `G${Date.now()}${rand()}` })
    .select("id")
    .single();
  if (pe) throw pe;

  // One window a few days ahead (well past the shortest notice), the default length.
  const start = DateTime.now().setZone(timeZone).plus({ days: 3 }).set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
  const end = start.plus({ minutes: appConfig.appointment.defaultDurationMin });
  // The owner's open slot around it (windows are offered only inside open slots).
  const { error: ae } = await admin
    .from("availability")
    .insert({ workspace_id: ws!.id, user_id: userId, during: `[${start.minus({ hours: 1 }).toISO()},${end.plus({ hours: 1 }).toISO()})` });
  if (ae) throw ae;
  const token = randomBytes(appConfig.booking.tokenBytes).toString("base64url");
  const { data: link, error: le } = await admin
    .from("booking_links")
    .insert({
      workspace_id: ws!.id,
      owner_user_id: userId,
      patient_id: patient!.id,
      title: "Check-up",
      duration_min: appConfig.appointment.defaultDurationMin,
      date_from: start.toISODate(),
      date_to: start.toISODate(),
      token,
    })
    .select("id")
    .single();
  if (le) throw le;
  const { error: we } = await admin
    .from("booking_link_windows")
    .insert({ link_id: link!.id, during: `[${start.toISO()},${end.toISO()})` });
  if (we) throw we;
  return token;
}

test("limits on repeated tries: per visitor, counted in the database, hashed", async ({ browser }) => {
  const ip = visitorIp();
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const page = await context.newPage();
  await page.goto(bookingRoute(await makeOpenLink()));

  // Try 1: the real tap. Keep its server-action request to replay.
  await page.getByRole("button", { name: /\d{1,2}:\d{2}/ }).first().click();
  const actionPost = page.waitForRequest((r) => r.method() === "POST" && Boolean(r.headers()["next-action"]));
  await page.getByRole("button", { name: "Request", exact: true }).click();
  const original: Request = await actionPost;
  await expect(page.getByText("Request sent.", { exact: false })).toBeVisible();

  const headers = await original.allHeaders();
  const replay = async (as: string) => {
    const res = await page.request.post(original.url(), {
      headers: { ...headers, "x-forwarded-for": as },
      data: original.postData() ?? "",
    });
    return res.text();
  };

  // Tries 2 … maxRequests: through the gate (the link itself is no longer open: not "too many").
  for (let i = 2; i <= maxRequests; i++) expect(await replay(ip), `try ${i}`).not.toContain("too_many_tries");
  // One more: stopped.
  expect(await replay(ip)).toContain("too_many_tries");
  // Someone else is not affected.
  expect(await replay(visitorIp())).not.toContain("too_many_tries");

  // The database never holds the address, only hashes. (The private schema isn't reachable
  // through the API, so read it in the local database container directly.)
  const hashes = execFileSync("docker", [
    "exec", "supabase_db_studental", "psql", "-U", "postgres", "-tA", "-c",
    "select ip_hash from private.booking_rate_hits order by at desc limit 50",
  ]).toString().trim().split("\n");
  expect(hashes.length).toBeGreaterThanOrEqual(maxRequests);
  for (const h of hashes) {
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain(ip);
  }
  await context.close();
});
