/** Texts: courses (Courses, a course's page, Home's My Courses). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  myCourses: "My Courses",
  seeAll: "See All",
  noCourses: "No Courses Yet",
  noCoursesText: "Add your courses to follow what each one still needs.",
  addCourse: "Add a Course",
  noRequirements: "No requirements yet",
  doneMark: "✓ Done",
  doneOf: (done: number, required: number) => `${done} of ${required}`,
  stillNeeded: (list: string) => `Still needed: ${list}`,
  toReview: (n: number) => `${n} to review`,
};

export const he: HebrewOf<typeof en> = {
  myCourses: "הקורסים שלי",
  seeAll: "הכול",
  noCourses: "עדיין אין קורסים",
  noCoursesText: "אפשר להוסיף קורסים ולעקוב אחרי מה שעוד נדרש בכל אחד מהם.",
  addCourse: "הוספת קורס",
  noRequirements: "עדיין אין דרישות",
  doneMark: "✓ הושלם",
  doneOf: (done: number, required: number) => `${done} מתוך ${required}`,
  stillNeeded: (list: string) => `עוד נדרש: ${list}`,
  toReview: (n: number) => `${n} לבדיקה`,
};
