import Link from "next/link";
import { PatientDetails } from "@/components/patients/patient-details";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getMyPatient } from "@/server/patients/patient-actions";

// One of my patients: details from this device, appointments from the server.
export default async function PatientPage({ params }: PageProps<"/patients/[code]">) {
  const { code } = await params;
  const user = await requireUser();
  const result = await getMyPatient(decodeURIComponent(code));
  if (!result.ok || !result.data) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p role="alert">{result.ok ? "This patient isn't in your list (maybe deleted)." : result.error}</p>
        <Link href={APP_ROUTES.patients} className="font-medium underline">Back to My Patients</Link>
      </div>
    );
  }
  return (
    <PatientDetails patient={result.data} now={new Date().toISOString()} settings={calendarSettings()} userId={user.id} />
  );
}
