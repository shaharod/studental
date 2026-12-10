import { CalendarView } from "@/components/calendar/calendar-view";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";

// Home page: the shared calendar.
export default async function CalendarPage() {
  const user = await requireUser();
  return <CalendarView settings={calendarSettings()} userId={user.id} />;
}
