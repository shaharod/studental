/**
 * Test setup for the public booking page (booking-safety's specs): an owner with an open slot,
 * a patient and an open link with one window, made directly with the admin client.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");

export const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
export const rand = () => Math.floor(Math.random() * 250) + 1;
export const visitorIp = () => `10.${rand()}.${rand()}.${rand()}`;
const { timeZone } = appConfig.calendar;

export async function makeOpenLink(): Promise<string> {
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

