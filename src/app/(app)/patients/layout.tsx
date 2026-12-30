import { NeedsApprovalBanner } from "@/components/devices/needs-approval-banner";
import { MyPatientsProvider } from "@/components/patients/my-patients";
import { PatientsManager } from "@/components/patients/patients-manager";
import { PatientsPanes } from "@/components/patients/patients-panes";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import { getLocale } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";

// My patients and one patient's page: codes from the server, names and phones from this device (loaded once
// for both). On computers the list stays next to the open patient.
export default async function PatientsLayout({ children }: LayoutProps<"/patients">) {
  const user = await requireUser();
  return (
    <MyPatientsProvider settings={calendarSettings(await getLocale())} userId={user.id}>
      <PatientsPanes
        list={<PatientsManager banner={<NeedsApprovalBanner addHref={accountScreenRoute(APP_ROUTES.accountDevicesAdd, APP_ROUTES.patients)} />} />}
      >
        {children}
      </PatientsPanes>
    </MyPatientsProvider>
  );
}
