import { PartnersScreen } from "@/components/partners/partners-screen";
import { SETTINGS_FROM, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings → Partners.
export default async function AccountPartnersPage({ searchParams }: PageProps<"/account/partners">) {
  await requireUser();
  return <PartnersScreen from={settingsFrom((await searchParams)[SETTINGS_FROM])} />;
}
