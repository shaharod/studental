import { CoursesList } from "@/components/courses/courses-list";
import { requireUser } from "@/server/auth/session";
import { getCoursesData } from "@/server/courses/actions";
import { coursesSettings } from "@/server/courses/settings";
import { getLocale } from "@/lib/i18n/server";

// My Courses: each course with its progress. Personal: only I see my courses.
export default async function CoursesPage() {
  await requireUser();
  const result = await getCoursesData();
  if (!result.ok) return <p role="alert" className="sd-page-grey text-body text-ink">{result.error}</p>;
  return <CoursesList data={result.data} settings={coursesSettings(await getLocale())} />;
}
