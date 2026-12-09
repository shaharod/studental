import { requireUser } from "@/server/auth/session";
import { signOut, signOutEverywhere } from "@/server/auth/actions";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

// Home page for logged-in users (temporary until the calendar exists).
export default async function HomePage() {
  const user = await requireUser(); // redirects unless logged in with 2FA
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", user.id).single();
  const { data: workspace } = await supabase.from("workspaces").select("name").single();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <h1 className="text-3xl font-semibold">Hello, {profile?.display_name}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Workspace: <span className="font-medium">{workspace?.name}</span>
      </p>
      <div className="flex flex-col gap-3">
        <form action={signOut}>
          <button type="submit" className="w-full rounded-lg border border-zinc-300 px-4 py-2 dark:border-zinc-700">
            Log out
          </button>
        </form>
        <form action={signOutEverywhere}>
          <button type="submit" className="w-full rounded-lg border border-red-300 px-4 py-2 text-red-700 dark:border-red-800 dark:text-red-300">
            Log out on all devices
          </button>
        </form>
      </div>
    </main>
  );
}
