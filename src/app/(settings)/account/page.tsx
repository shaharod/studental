import { PartnersScreen } from "@/components/partners/partners-screen";
import { SETTINGS_FROM, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings. The list itself is in the layout; next to it, on computers, the first screen: Partners.
export default async function AccountSettingsPage({ searchParams }: PageProps<"/account">) {
  await requireUser();
  return <PartnersScreen from={settingsFrom((await searchParams)[SETTINGS_FROM])} />;
}
