import { NeedsApprovalBanner } from "@/components/devices/needs-approval-banner";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import { PatientsManager } from "@/components/patients/patients-manager";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getLocale } from "@/lib/i18n/server";

// My patients: codes from the server, names and phones from this device, and the backup file.
export default async function PatientsPage() {
  const user = await requireUser();
  return (
    <div className="sd-page-grey sd-column mx-auto w-full max-w-2xl">
      <PatientsManager
        settings={calendarSettings(await getLocale())}
        userId={user.id}
        banner={<NeedsApprovalBanner addHref={accountScreenRoute(APP_ROUTES.accountDevicesAdd, APP_ROUTES.patients)} />}
      />
    </div>
  );
}
