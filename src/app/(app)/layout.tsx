import Link from "next/link";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

// Frame around every page after login: a greeting and the navigation.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", user.id).single();

  const link = "rounded-lg px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800";
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-3 sm:p-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold">Hello, {profile?.display_name}</h1>
        <nav className="ms-auto flex gap-1 text-sm">
          <Link href={APP_ROUTES.calendar} className={link}>Calendar</Link>
          <Link href={APP_ROUTES.patients} className={link}>Patients</Link>
          <Link href={APP_ROUTES.account} className={link}>Account</Link>
        </nav>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
