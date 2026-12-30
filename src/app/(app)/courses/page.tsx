import { CoursesScreen } from "@/components/courses/courses-screen";
import { getLocale } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";
import { coursesSettings } from "@/server/courses/settings";

// My Courses: each course with its progress (on a computer, the first one open next to the list).
// Personal: only I see my courses.
export default async function CoursesPage() {
  const user = await requireUser();
  const result = await getCoursesData();
  if (!result.ok) return <p role="alert" className="sd-page-grey text-body text-ink">{result.error}</p>;
  const locale = await getLocale();
  return <CoursesScreen data={result.data} courseId={null} settings={coursesSettings(locale)} calendarSettings={calendarSettings(locale)} userId={user.id} />;
}
