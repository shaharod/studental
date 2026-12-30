/** Texts: Home (greeting, Today, the welcome message). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  /** By the local hour (config calendar.greetingHours). */
  greeting: { morning: "Good Morning", afternoon: "Good Afternoon", evening: "Good Evening", night: "Good Night" },
  today: "Today",
  appointments: (n: number) => (n === 1 ? "1 appointment" : `${n} appointments`),
  thisWeek: "This Week",
  noAppointments: "No appointments today.",
  noAppointmentsDay: "No appointments this day.",
  next: (day: string) => `Next: ${day}`,
  openCalendar: "Open Calendar",
  noProcedure: "No procedure",
  /** My role in the appointment. */
  main: "Main",
  assisting: "Assisting",
  /** The small line of an appointment: I'm the main, my partner assists / I assist my partner. */
  withPartner: (name: string) => `with ${name}`,
  assistingPartner: (name: string) => `Assisting ${name}`,
  /** Ongoing Courses and its switch. */
  ongoingCourses: "Ongoing Courses",
  coursesView: "Show courses as",
  stillToDo: "Still to do",
  progress: "Progress",
  /** Finish Setting Up. */
  finishSetup: "Finish Setting Up",
  setupDone: (done: number, total: number) => `${done} of ${total} done`,
  hideTip: "Hide this tip",
  tips: {
    install: { title: "Install the App", text: "Add appointments to your calendar and get notifications." },
    secondDevice: {
      title: "Add a Second Device",
      phone: "A backup for your patient names. If you lose this phone, they are lost.",
      computer: "Keep patient names safe if you lose this one.",
    },
    notifications: { title: "Turn On Notifications", text: "Hear about new booking requests and partner changes." },
    invitePartner: { title: "Invite Your Partner", text: "Plan patients together in shared open slots." },
    addCourses: { title: "Add Your Courses", text: "Follow what each course still needs." },
  },
  welcomeTitle: "Welcome!",
  welcomeText: "This app holds sensitive information (patient names and procedures).",
  passkeyTitle: "Log In with a Passkey Next Time?",
  passkeyText: "Use Face ID, fingerprint or your phone's PIN instead of your password and an emailed code.",
  notNow: "Not Now",
  turnOn: "Turn On",
  passkeyLater: "You can change this any time in Account Settings → Passkeys.",
};

export const he: HebrewOf<typeof en> = {
  greeting: { morning: "בוקר טוב", afternoon: "צהריים טובים", evening: "ערב טוב", night: "לילה טוב" },
  today: "היום",
  appointments: (n: number) => (n === 1 ? "תור אחד" : `${n} תורים`),
  thisWeek: "השבוע",
  noAppointments: "אין תורים היום.",
  noAppointmentsDay: "אין תורים ביום הזה.",
  next: (day: string) => `התור הבא: ${day}`,
  openCalendar: "פתיחת היומן",
  noProcedure: "ללא טיפול",
  main: { m: "מטפל ראשי", f: "מטפלת ראשית", n: "בתפקיד מטפל ראשי" },
  assisting: { m: "סייע", f: "סייעת", n: "בתפקיד סייע" },
  withPartner: (name: string) => `עם ${name}`,
  assistingPartner: (name: string) => ({ m: `סייע של ${name}`, f: `סייעת של ${name}`, n: `סיוע אצל ${name}` }),
  ongoingCourses: "קורסים פעילים",
  coursesView: "תצוגת הקורסים",
  stillToDo: "מה נשאר",
  progress: "התקדמות",
  finishSetup: "השלמת ההגדרה",
  setupDone: (done: number, total: number) => `${done} מתוך ${total} ${done === 1 ? "הושלם" : "הושלמו"}`,
  hideTip: "הסתרת ההצעה",
  tips: {
    install: { title: "התקנת האפליקציה", text: "הוספת תורים ליומן האישי וקבלת התראות." },
    secondDevice: {
      title: "הוספת מכשיר שני",
      phone: "גיבוי לשמות המטופלים. אם הטלפון הזה יאבד, השמות יאבדו איתו.",
      computer: "שמות המטופלים יישמרו גם אם המחשב הזה יאבד.",
    },
    notifications: { title: "הפעלת התראות", text: "עדכון על בקשות תור חדשות ועל שינויים של השותפים." },
    invitePartner: { title: "הזמנת שותף", text: "תכנון מטופלים יחד בזמנים פתוחים משותפים." },
    addCourses: { title: "הוספת הקורסים שלך", text: "מעקב אחרי מה שעוד נדרש בכל קורס." },
  },
  welcomeTitle: { m: "ברוך הבא!", f: "ברוכה הבאה!", n: "ברוכים הבאים!" },
  welcomeText: "האפליקציה שומרת מידע רגיש (שמות מטופלים וטיפולים).",
  passkeyTitle: "להתחבר עם מפתח גישה בפעם הבאה?",
  passkeyText: "אפשר להשתמש ב-Face ID, בטביעת אצבע או בקוד הטלפון במקום בסיסמה ובקוד שנשלח במייל.",
  notNow: "לא עכשיו",
  turnOn: "הפעלה",
  passkeyLater: "אפשר לשנות את זה בכל זמן בהגדרות חשבון ← מפתחות גישה.",
};
