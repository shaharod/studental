/**
 * Shared parts of the manual's screenshot story: the made-up people, taking a picture (with a red
 * ring around the thing being explained), and keeping each person's phone between the files.
 */
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { chromium, devices, expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { appConfig, TEST_INSTALLED_UA_MARK } from "../../../src/config/app.config";
import { getMessages } from "../../../src/lib/i18n/messages";

process.loadEnvFile(".env.local");

const here = dirname(fileURLToPath(import.meta.url));
/** The language of this run: MANUAL_LANG=he takes the Hebrew guide's pictures (same story, Hebrew app). */
export const LANG = process.env.MANUAL_LANG === "he" ? "he" : "en";
/** The app's texts in this language (neutral Hebrew, what a new user sees). For texts with a name or number in them. */
export const T = getMessages(LANG, null);
/** One of two texts by language (the made-up people and procedures). */
export const say = (en: string, he: string) => (LANG === "he" ? he : en);

/** The pictures live where the app serves them (the in-app guide page shows them too). Hebrew: in he/. */
export const SHOTS = join(here, "..", "..", "..", "public", "manual", "shots", ...(LANG === "he" ? ["he"] : []));
const STATE = join(here, ".state", LANG);
mkdirSync(SHOTS, { recursive: true });
mkdirSync(STATE, { recursive: true });

/** The two students (Grey's Anatomy characters, user's choice). Meredith is "you" in most chapters. */
export const MEREDITH = { first: say("Meredith", "מרדית"), last: say("Grey", "גריי"), email: "meredith.grey@example.com", key: "meredith" } as const;
export const CRISTINA = { first: say("Cristina", "כריסטינה"), last: say("Yang", "יאנג"), email: "cristina.yang@example.com", key: "cristina" } as const;
export type Person = typeof MEREDITH | typeof CRISTINA;
export const PASSWORD = "Seattle" + "Grace1".padEnd(appConfig.auth.passwordMinLength, "x");

/** Patients (more Grey's Anatomy characters). Phones are made up. */
export const PATIENTS = {
  denny: { name: say("Denny Duquette", "דני דוקט"), phone: "050-111-2233" },
  izzie: { name: say("Izzie Stevens", "איזי סטיבנס"), phone: "052-444-5566" },
  george: { name: say("George O'Malley", "ג׳ורג׳ או׳מאלי"), phone: "054-777-8899" },
  richard: { name: say("Richard Webber", "ריצ׳רד ובר"), phone: "053-222-3344" },
  addison: { name: say("Addison Montgomery", "אדיסון מונטגומרי"), phone: "058-555-6677" },
} as const;

/** The procedures in the story. */
export const PROCEDURES = {
  filling: say("Composite filling", "סתימת קומפוזיט"),
  crown: say("Crown preparation", "השחזה לכתר"),
  scaling: say("Scaling and root planing", "הסרת אבנית והקצעת שורשים"),
  rootCanal: say("Root canal treatment", "טיפול שורש"),
  extraction: say("Extraction", "עקירה"),
  checkup: say("Check-up", "בדיקה"),
  cleaning: say("Cleaning", "ניקוי אבנית"),
} as const;

/** Escapes a text for use inside a RegExp. */
export const rx = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One made-up address for the whole run: logins and booking pages count tries per address. */
const r = () => Math.floor(Math.random() * 250) + 1;
export const VISITOR_IP = `10.${r()}.${r()}.${r()}`;

/** The local Supabase database (Docker), for removing the demo students before a new run. */
export const LOCAL_DB_CONTAINER = process.env.MANUAL_DB_CONTAINER ?? "supabase_db_studental";

/** The app's live address, shown in the pictures instead of the local one. */
export const LIVE_ORIGIN = "https://studental.vercel.app";

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export const { timeZone } = appConfig.calendar;
export const now = () => DateTime.now().setZone(timeZone);

/** A day in the week shown in the pictures: next week (the app books only ahead), 0 = Sunday. */
export function nextWeekDay(weekday: number) {
  const sunday = now().startOf("day").minus({ days: now().weekday % 7 });
  return sunday.plus({ days: 7 + weekday });
}

/** Saves what the phone shows (the screen only, like a phone screenshot). `ring`: circles that element in red. */
export async function shot(page: Page, name: string, ring?: Locator | Locator[]) {
  await page.waitForTimeout(400); // windows slide in; the calendar settles
  const rings = ring ? (Array.isArray(ring) ? ring : [ring]) : [];
  for (const l of rings) {
    const box = await l.boundingBox();
    if (!box) continue;
    await page.evaluate((b) => {
      const d = document.createElement("div");
      d.dataset.manualRing = "";
      const pad = 5;
      Object.assign(d.style, {
        position: "fixed",
        left: `${b.x - pad}px`,
        top: `${b.y - pad}px`,
        width: `${b.width + pad * 2}px`,
        height: `${b.height + pad * 2}px`,
        border: "3px solid #dc2626",
        borderRadius: "12px",
        zIndex: "2147483647",
        pointerEvents: "none",
      });
      document.body.appendChild(d);
    }, box);
  }
  // The pictures show the live address, not this test server's: swapped for the picture only, then put back
  // (the page keeps working with the real local address).
  await page.evaluate(([from, to]) => {
    const w = window as unknown as { __manualUndo?: (() => void)[] };
    w.__manualUndo = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const node = n;
      const was = node.nodeValue ?? "";
      if (!was.includes(from)) continue;
      node.nodeValue = was.replaceAll(from, to);
      w.__manualUndo.push(() => (node.nodeValue = was));
    }
    document.querySelectorAll("input, textarea").forEach((el) => {
      const f = el as HTMLInputElement;
      const was = f.value;
      if (!was.includes(from)) return;
      f.value = was.replaceAll(from, to);
      w.__manualUndo!.push(() => (f.value = was));
    });
  }, [new URL(page.url()).origin, LIVE_ORIGIN]);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  await page.evaluate(() => (window as unknown as { __manualUndo?: (() => void)[] }).__manualUndo?.forEach((undo) => undo()));
  await page.evaluate(() => document.querySelectorAll("[data-manual-ring]").forEach((d) => d.remove()));
}

/** A browser in this run's language: the app follows it (sign-up, the patient's booking page). */
export const LANGUAGE = {
  locale: LANG === "he" ? "he-IL" : "en-GB",
  extraHTTPHeaders: { "x-forwarded-for": VISITOR_IP, "accept-language": LANG === "he" ? "he-IL,he;q=0.9" : "en-GB,en;q=0.9" },
};

/** The app under test (same as playwright.config.ts: a production build on its own port). */
const BASE_URL = `http://localhost:${Number(process.env.MANUAL_PORT ?? 3100)}`;
/** Each person's phone is a real browser profile on disk, kept between the files: its device key (Revision 4)
 *  is a browser key that can't be copied out, so a saved login state alone would make every file a new device. */
const openPhones = new Map<string, BrowserContext>();

/**
 * A phone for one person: the one kept from the last file (logged in, device added, names on it), or a new
 * one (`fresh`). `profile` names a SECOND phone of the same person (e.g. "meredith-new"), always fresh.
 */
export async function phone(_browser: Browser, who: Person, fresh = false, profile?: string): Promise<{ context: BrowserContext; page: Page }> {
  const dir = join(STATE, `phone-${profile ?? who.key}`);
  // One browser per profile at a time: close the one a file before left open.
  await openPhones.get(dir)?.close().catch(() => {});
  openPhones.delete(dir);
  if (fresh || profile) rmSync(dir, { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(dir, {
    ...devices["iPhone 13"],
    userAgent: `${devices["iPhone 13"].userAgent} ${TEST_INSTALLED_UA_MARK}`, // as in playwright.config.ts
    deviceScaleFactor: 2,
    baseURL: BASE_URL,
    ...LANGUAGE,
  });
  openPhones.set(dir, context);
  // Safety: these phones never reach the live site.
  await context.route(`${LIVE_ORIGIN}/**`, (route) => route.abort());
  // No "Install Studental" bar in the pictures (chapter 1 shows it on purpose, on a fresh phone).
  if (!fresh) await context.addInitScript(() => localStorage.setItem("sd_install_banner_snoozed_at", String(Date.now())));
  return { context, page: context.pages()[0] ?? (await context.newPage()) };
}

/** Kept for the files' last step: the phone's profile is already on disk, so this only closes it. */
export async function savePhone(context: BrowserContext, who: Person) {
  void who;
  for (const [dir, c] of openPhones) if (c === context) openPhones.delete(dir);
  await context.close();
}

/** Closes the welcome message (shown right after a login) if it's there. */
export async function closeWelcome(page: Page) {
  const welcome = page.getByRole("dialog", { name: T.home.welcomeTitle });
  await welcome.waitFor({ timeout: 4000 }).catch(() => {});
  if (await welcome.isVisible().catch(() => false)) {
    await welcome.getByRole("button", { name: T.common.ok }).click();
    await expect(welcome).toHaveCount(0);
  }
}

/** Fills Date / From / To in the open window. */
export async function fillTimes(page: Page, day: DateTime, from: string, to: string) {
  const dialog = page.getByRole("dialog").last();
  await dialog.getByLabel(T.ui.date, { exact: true }).fill(day.toFormat("yyyy-MM-dd"));
  await dialog.getByLabel(T.ui.from, { exact: true }).fill(from);
  await dialog.getByLabel(T.ui.to, { exact: true }).fill(to);
}

/** A short message at the bottom of the screen ("Booked P-7K2."). */
export const toast = (page: Page) => page.locator("p[role=status]").last();

/** Opens a tab (the bar at the bottom) and waits for its slide to finish. */
export async function tab(page: Page, to: keyof typeof T.nav.tabs) {
  const name = T.nav.tabs[to];
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  await page.waitForTimeout(appConfig.nav.tabFadeMs + 300);
}

/** The n-th calendar block with this class that is on the screen now (the calendar also draws the weeks on
 *  either side), left to right, then top to bottom. Waits a little for the calendar to draw. */
export async function onScreen(page: Page, selector: string, n = 0): Promise<Locator> {
  const all = page.locator(selector);
  const width = page.viewportSize()!.width;
  for (let tries = 0; ; tries++) {
    const boxes: { i: number; x: number; y: number }[] = [];
    for (let i = 0; i < (await all.count()); i++) {
      const b = await all.nth(i).boundingBox();
      if (b && b.x >= 0 && b.x + b.width <= width + 1 && b.width > 2) boxes.push({ i, x: Math.round(b.x), y: b.y });
    }
    if (boxes.length > n) {
      // In reading order: Sunday first (on the right in Hebrew), then down.
      boxes.sort((a, z) => (LANG === "he" ? z.x - a.x : a.x - z.x) || a.y - z.y);
      return all.nth(boxes[n].i);
    }
    if (tries > 20) throw new Error(`only ${boxes.length} "${selector}" on screen`);
    await page.waitForTimeout(250);
  }
}

/** Scrolls the calendar's hours so this time ("07:00") is at the top. */
export async function scrollHoursTo(page: Page, time: string) {
  await page.waitForTimeout(300);
  await page.evaluate((t) => {
    const lane = document.querySelector<HTMLElement>(`td.fc-timegrid-slot-lane[data-time="${t}:00"]`);
    if (!lane) return;
    // The box whose hours scroll (on phones the inner one; see calendar-view.tsx).
    const boxes = [...document.querySelectorAll<HTMLElement>(".sd-strip-v, .sd-strip")];
    const box = boxes.find((b) => getComputedStyle(b).overflowY === "auto" || getComputedStyle(b).overflowY === "scroll");
    if (!box) return;
    box.scrollTop += lane.getBoundingClientRect().top - box.getBoundingClientRect().top - 40;
  }, time);
  await page.waitForTimeout(500);
}

/** A person's user id (from the local database). */
export async function userId(who: Person): Promise<string> {
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  return data.users.find((u) => u.email === who.email)!.id;
}

/** The + button at the bottom of the calendar. (On the everyday calendar it needs a green time in the
 *  week shown; otherwise the app answers "No Open Slot".) */
export async function tapPlus(page: Page, what: "appointment" | "slot") {
  const [button, title] = what === "appointment" ? [T.calendar.newAppointmentLabel, T.calendar.newAppointment] : [T.calendar.newSlot, T.calendar.addSlot];
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByRole("dialog", { name: title })).toBeVisible();
}

/** The top row's Account menu (the circle with the initials), opened. Right after a page change it may not answer yet: tap until it's open. */
export async function openAccountMenu(page: Page) {
  await expect(async () => {
    const item = page.getByRole("menuitem", { name: T.nav.logOut, exact: true });
    if (!(await item.isVisible())) await page.getByRole("button", { name: T.nav.account, exact: true }).click();
    await expect(item).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
}

/** Home's greeting, whatever the hour. */
export const greeting = (page: Page) => page.getByRole("heading", { level: 1, name: new RegExp(`, ${rx(MEREDITH.first)}$`) });

/** The top row's Inbox button while it has a red number. */
export const inboxWithCount = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: new RegExp(`^${rx(T.inbox.withCount(0)).replace("0", "\\d+")}$`) });

/** A text from the catalog with a part that varies, written as "§": like(T.devices.list.renameWho("§")). */
export const like = (text: string) => new RegExp(`^${rx(text).replaceAll("§", ".+")}$`);
