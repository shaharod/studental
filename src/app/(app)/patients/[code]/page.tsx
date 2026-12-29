import Link from "next/link";
import { PatientDetails } from "@/components/patients/patient-details";
import { buttonClass } from "@/components/ui/button";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getPartnerState } from "@/server/partners/actions";
import { getMyPatient } from "@/server/patients/patient-actions";
import { getLocale, getT } from "@/lib/i18n/server";

// One of my patients: details from this device, appointments from the server.
// The back button (to My Patients, or Home when opened from Home) is in the frame's top row.
export default async function PatientPage({ params }: PageProps<"/patients/[code]">) {
  const { code } = await params;
  const user = await requireUser();
  const [result, partnerState, t] = await Promise.all([getMyPatient(decodeURIComponent(code)), getPartnerState(), getT()]);
  // My partners, for "With" on Send Booking Link.
  const partners = partnerState.ok ? partnerState.data.partners.map(({ id, name, fullName }) => ({ id, name, fullName })) : [];
  if (!result.ok || !result.data) {
    return (
      <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col items-start gap-3 text-body text-ink">
        <p role="alert">{result.ok ? t.patients.page.notInList : result.error}</p>
        <Link href={APP_ROUTES.patients} className={buttonClass("tinted", "small")}>{t.patients.page.backToList}</Link>
      </div>
    );
  }
  return (
    <PatientDetails patient={result.data} now={new Date().toISOString()} settings={calendarSettings(await getLocale())} userId={user.id} partners={partners} />
  );
}
