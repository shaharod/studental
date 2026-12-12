import Link from "next/link";
import { CourseDetails } from "@/components/courses/course-details";
import { APP_ROUTES, BACK_FROM } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";
import { coursesSettings } from "@/server/courses/settings";

// One of my courses: requirements, progress and the procedures I logged.
export default async function CoursePage({ params, searchParams }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  // Opened from Home: the back link goes to Home. Only that exact value counts.
  const fromHome = (await searchParams)[BACK_FROM.param] === BACK_FROM.home;
  const back = fromHome ? { href: APP_ROUTES.home, label: "Home" } : undefined;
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
      back={back}
    />
  );
}
