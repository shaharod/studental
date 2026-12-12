import { PatientsManager } from "@/components/patients/patients-manager";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";

// My patients: codes from the server, names and phones from this device, and the backup file.
export default async function PatientsPage() {
  const user = await requireUser();
  return <PatientsManager settings={calendarSettings()} userId={user.id} email={user.email} />;
}
