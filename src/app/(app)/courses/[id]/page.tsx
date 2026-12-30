import Link from "next/link";
import { CoursesScreen } from "@/components/courses/courses-screen";
import { buttonClass } from "@/components/ui/button";
import { APP_ROUTES } from "@/lib/app-routes";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";
import { coursesSettings } from "@/server/courses/settings";
import { getLocale } from "@/lib/i18n/server";

// One of my courses: requirements, progress and the procedures I logged (on a computer, next to the list).
// The back button (to My Courses, or Home when opened from Home) is in the frame's top row.
export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const result = await getCoursesData();
  const course = result.ok ? result.data.courses.find((c) => c.id === id) : undefined;
  if (!result.ok || !course) {
    const t = await getT();
    return (
      <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col items-start gap-3 text-body text-ink">
        <p role="alert">{result.ok ? t.courses.notInList : result.error}</p>
        <Link href={APP_ROUTES.courses} className={buttonClass("tinted", "small")}>{t.courses.backToCourses}</Link>
      </div>
    );
  }
  const locale = await getLocale();
  return <CoursesScreen data={result.data} courseId={course.id} settings={coursesSettings(locale)} calendarSettings={calendarSettings(locale)} userId={user.id} />;
}
