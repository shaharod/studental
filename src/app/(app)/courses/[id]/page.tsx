import Link from "next/link";
import { CourseDetails } from "@/components/courses/course-details";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";
import { coursesSettings } from "@/server/courses/settings";

// One of my courses: requirements, progress and the procedures I logged.
// The back button (to My Courses, or Home when opened from Home) is in the frame's top row.
export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const result = await getCoursesData();
  const course = result.ok ? result.data.courses.find((c) => c.id === id) : undefined;
  if (!result.ok || !course) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p role="alert">{result.ok ? "This course isn't in your list (maybe deleted)." : result.error}</p>
        <Link href={APP_ROUTES.courses} className="font-medium underline">Back to My Courses</Link>
      </div>
    );
  }
  return (
    <CourseDetails
      key={course.id}
      course={course}
      data={result.data}
      settings={coursesSettings()}
      calendarSettings={calendarSettings()}
      userId={user.id}
    />
  );
}
