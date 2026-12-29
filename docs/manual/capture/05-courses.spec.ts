/**
 * Chapters 7–8: Courses and Home. Meredith adds courses and requirements, logs one by hand, and
 * gives appointments a course. Then some appointments are moved into the past and into today
 * (straight in the database: the app books only ahead), so Home and "to review" have something
 * to show. Run in the daytime: "today" pictures use times around now.
 */
import { DateTime } from "luxon";
import { expect, test, type Page } from "@playwright/test";
import { MEREDITH, PROCEDURES, T, admin, now, phone, rx, savePhone, say, shot, tab, toast, userId } from "./helpers";
import { appConfig } from "../../../src/config/app.config";

const OPERATIVE = say("Operative Dentistry", "רפואה משמרת");
const COURSES = [
  { name: OPERATIVE, requirements: [[PROCEDURES.filling, 5], [PROCEDURES.crown, 2]] },
  { name: say("Periodontics", "פריודונטיה"), requirements: [[PROCEDURES.scaling, 4]] },
  { name: say("Endodontics", "אנדודונטיה"), requirements: [[PROCEDURES.rootCanal, 3]] },
] as const;

/** "1 to review ›" and the review window's Count buttons ("Count Composite filling on …"). */
const TO_REVIEW = new RegExp(rx(T.courses.toReview(0).replace("0", "").trim()));
const COUNT = new RegExp(`^${rx(T.courses.countFor("§", "").split("§")[0])}`);

async function addCourse(page: Page, name: string, picture?: string) {
  await page.getByRole("button", { name: T.courses.addCourseButton }).click();
  await page.getByRole("dialog").getByLabel(T.courses.courseName).fill(name);
  if (picture) await shot(page, picture);
  await page.getByRole("dialog").getByRole("button", { name: T.courses.addCourseTitle }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function addRequirement(page: Page, procedure: string, count: number, picture?: string) {
  await page.getByRole("button", { name: T.courses.addRequirementButton }).click();
  await page.getByRole("dialog").getByLabel(T.calendar.procedure).fill(procedure);
  await page.getByRole("dialog").getByLabel(T.courses.howMany).fill(String(count));
  if (picture) await shot(page, picture);
  await page.getByRole("dialog").getByRole("button", { name: T.courses.addRequirement }).click();
  await expect(toast(page)).toHaveText(T.courses.requirementAdded);
}

test("courses and home", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/");
  await tab(m.page, "courses");
  await shot(m.page, "courses-empty", m.page.getByRole("button", { name: T.courses.addCourseButton }));

  for (const [i, course] of COURSES.entries()) {
    if (i > 0) await tab(m.page, "courses");
    await addCourse(m.page, course.name, i === 0 ? "courses-add" : undefined);
    if (i === 0) await shot(m.page, "course-new", m.page.getByRole("button", { name: T.courses.addRequirementButton }));
    for (const [j, [procedure, count]] of course.requirements.entries()) {
      await addRequirement(m.page, procedure, count, i === 0 && j === 0 ? "course-add-requirement" : undefined);
    }
  }

  // Log a procedure by hand (one done before using the app).
  await tab(m.page, "courses");
  await m.page.getByRole("link", { name: new RegExp(OPERATIVE) }).click();
  await m.page.getByRole("button", { name: T.courses.logProcedure(PROCEDURES.filling) }).click();
  await expect(m.page.getByRole("dialog", { name: T.courses.logTitle })).toBeVisible();
  await shot(m.page, "course-log");
  await m.page.getByRole("dialog", { name: T.courses.logTitle }).getByRole("button", { name: new RegExp(`^${rx(T.courses.log)}`) }).last().click();
  await expect(toast(m.page)).toContainText(T.courses.logged("§").split("§")[0].trim());

  // Each appointment gets its course (as if chosen with "+ Add Course" when booking).
  const db = admin();
  const me = await userId(MEREDITH);
  const { data: courses } = await db.from("courses").select("id, name").eq("user_id", me);
  const courseOf = (title: string) => {
    const c = COURSES.find((c) => c.requirements.some(([p]) => p === title));
    return courses!.find((x) => x.name === c?.name)?.id;
  };
  const { data: mine } = await db
    .from("appointment_participants")
    .select("appointment_id, appointments!inner(id, title, starts_at, ends_at)")
    .eq("user_id", me);
  type Row = { appointment_id: string; appointments: { id: string; title: string; starts_at: string; ends_at: string } };
  const rows = (mine as unknown as Row[]) ?? [];
  for (const r of rows) {
    const course = courseOf(r.appointments.title);
    if (course) await db.from("appointment_courses").insert({ user_id: me, appointment_id: r.appointment_id, course_id: course });
  }

  // Move some into the past / today. Earlier this week: the composite filling and the root canal (to review).
  // Today: the scaling (finished this morning) and the crown preparation (later today).
  const grid = appConfig.appointment.gridMin;
  const round = (d: ReturnType<typeof now>) => d.set({ minute: Math.floor(d.minute / grid) * grid, second: 0, millisecond: 0 });
  const today = now();
  const moves: Record<string, ReturnType<typeof now>> = {
    [PROCEDURES.filling]: today.minus({ days: 2 }).set({ hour: 10, minute: 0, second: 0, millisecond: 0 }),
    [PROCEDURES.rootCanal]: today.minus({ days: 1 }).set({ hour: 13, minute: 0, second: 0, millisecond: 0 }),
    [PROCEDURES.scaling]: round(today.minus({ hours: 4 })),
    // In an hour, but never after midnight (then it wouldn't be today's any more).
    [PROCEDURES.crown]: round(DateTime.min(today.plus({ hours: 1 }), today.endOf("day"))),
  };
  for (const r of rows) {
    const start = moves[r.appointments.title];
    if (!start) continue;
    const length = Date.parse(r.appointments.ends_at) - Date.parse(r.appointments.starts_at);
    const { error } = await db
      .from("appointments")
      .update({ starts_at: start.toISO(), ends_at: start.plus({ milliseconds: length }).toISO() })
      .eq("id", r.appointment_id);
    expect(error).toBeNull();
  }

  // Home.
  await tab(m.page, "home");
  await m.page.reload();
  await expect(m.page.getByText(PROCEDURES.crown).first()).toBeVisible();
  await shot(m.page, "home");
  await m.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot(m.page, "home-courses", m.page.getByText(TO_REVIEW).first());
  await m.page.evaluate(() => window.scrollTo(0, 0));

  // My Courses and one course.
  await tab(m.page, "courses");
  await shot(m.page, "courses-list");
  await m.page.getByRole("link", { name: new RegExp(OPERATIVE) }).click();
  await expect(m.page.getByRole("heading", { name: OPERATIVE })).toBeVisible();
  await shot(m.page, "course-page", m.page.getByRole("button", { name: TO_REVIEW }).first());

  // Review: Count.
  await m.page.getByRole("button", { name: TO_REVIEW }).first().click();
  await expect(m.page.getByRole("dialog")).toBeVisible();
  await shot(m.page, "course-review", m.page.getByRole("dialog").getByRole("button", { name: COUNT }).first());
  await m.page.getByRole("dialog").getByRole("button", { name: COUNT }).first().click();
  await expect(m.page.getByRole("dialog").getByText(T.courses.allReviewed)).toBeVisible();
  await m.page.getByRole("dialog").getByRole("button", { name: T.common.done }).click();

  // What's done for a requirement.
  await m.page.getByRole("button", { name: T.courses.showDone(PROCEDURES.filling) }).click();
  await expect(m.page.getByRole("dialog")).toBeVisible();
  await shot(m.page, "course-done");
  await m.page.getByRole("dialog").getByRole("button", { name: T.common.done }).click();
  await shot(m.page, "course-page-after");

  await savePhone(m.context, MEREDITH);
});
