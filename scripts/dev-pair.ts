/**
 * DEVELOPMENT ONLY: makes two existing local accounts partners, without an invite link.
 *
 *   npm run dev:pair -- first@example.com second@example.com
 *
 * Partners are a link (migration 16): each keeps their own calendar.
 * Refuses to run against anything but the local database.
 */
import { createClient } from "@supabase/supabase-js";

const [emailA, emailB] = process.argv.slice(2).map((e) => e.toLowerCase());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SECRET_KEY ?? "";

function stop(message: string): never {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

if (!emailA || !emailB || emailA === emailB) stop("Usage: npm run dev:pair -- first@example.com second@example.com");
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") stop(`Refusing: ${host} is not the local database.`);

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 });
if (listError) stop(`Could not list users: ${listError.message}`);
const find = (email: string) => list.users.find((u) => u.email?.toLowerCase() === email) ?? stop(`No account with email ${email}. Sign up first.`);
const a = find(emailA);
const b = find(emailB);

// Partners are a link between two people (migration 16); each keeps their own calendar.
const [userA, userB] = [a.id, b.id].sort();
const { data: existing } = await db.from("partner_links").select("user_a").eq("user_a", userA).eq("user_b", userB).maybeSingle();
if (existing) stop("They are already partners.");
const { error } = await db.from("partner_links").insert({ user_a: userA, user_b: userB });
if (error) stop(`Could not link them: ${error.message}`);
console.log(`\n  Done: ${emailA} and ${emailB} are now partners.\n`);
