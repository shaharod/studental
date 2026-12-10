/**
 * DEVELOPMENT ONLY: puts two existing local accounts in the same workspace, as partners.
 * (The real invite/join flow comes in Milestone 2.)
 *
 *   npm run dev:pair -- first@example.com second@example.com
 *
 * The second account leaves its own solo workspace and joins the first one's.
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

const { data: aMember } = await db.from("workspace_members").select("workspace_id").eq("user_id", a.id).eq("status", "active").single();
if (!aMember) stop(`${emailA} has no active workspace.`);
const ws = aMember.workspace_id as string;

const { data: bMember } = await db.from("workspace_members").select("workspace_id").eq("user_id", b.id).eq("status", "active").maybeSingle();
if (bMember?.workspace_id === ws) stop("They are already partners.");

if (bMember) {
  const { error } = await db.from("workspace_members").delete().eq("user_id", b.id).eq("workspace_id", bMember.workspace_id);
  if (error) stop(`Could not take ${emailB} out of their workspace: ${error.message}`);
}
const { error } = await db.from("workspace_members").insert({ workspace_id: ws, user_id: b.id, status: "active" });
if (error) stop(`Could not add ${emailB}: ${error.message}`);
console.log(`\n  Done: ${emailA} and ${emailB} now share a workspace.\n`);
