import { requireUser } from "@/server/auth/session";

// Frame for screens opened from the Account menu (Account Settings): no greeting and no page links,
// only the page itself, which has its own "‹ Back".
export default async function SettingsLayout({ children }: LayoutProps<"/">) {
  await requireUser(); // redirects unless logged in
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
