import Link from "next/link";
import { PatientDetails } from "@/components/patients/patient-details";
import { APP_ROUTES, BACK_FROM } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getPartnerState } from "@/server/partners/actions";
import { getMyPatient } from "@/server/patients/patient-actions";

// One of my patients: details from this device, appointments from the server.
export default async function PatientPage({ params, searchParams }: PageProps<"/patients/[code]">) {
  const { code } = await params;
  // Opened from Home: the back link goes to Home. Only that exact value counts.
  const fromHome = (await searchParams)[BACK_FROM.param] === BACK_FROM.home;
  const back = fromHome ? { href: APP_ROUTES.home, label: "Home" } : undefined;
  const user = await requireUser();
  const [result, partnerState] = await Promise.all([getMyPatient(decodeURIComponent(code)), getPartnerState()]);
  // My partners, for "With" on Send Booking Link.
  const partners = partnerState.ok ? partnerState.data.partners.map(({ id, name, fullName }) => ({ id, name, fullName })) : [];
  if (!result.ok || !result.data) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p role="alert">{result.ok ? "This patient isn't in your list (maybe deleted)." : result.error}</p>
        <Link href={APP_ROUTES.patients} className="font-medium underline">Back to My Patients</Link>
      </div>
    );
  }
  return (
    <PatientDetails patient={result.data} now={new Date().toISOString()} settings={calendarSettings()} userId={user.id} back={back} partners={partners} />
  );
}
