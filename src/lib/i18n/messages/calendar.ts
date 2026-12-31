/** Texts: calendar (and words the booking dialogs share with it). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import { ltr } from "../bidi";
import type { HebrewOf } from "../types";

export const en = {
  with: "With",
  noPartner: "No partner",
  length: "Length",
  /** A length: "45 min", "1 h", "1 h 30 min". */
  duration: (h: number, m: number) => (h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`),
  nameInTitle: "The procedure looks like it contains a patient's name. Write the procedure only.",

  // Blocks on the calendar (lib/calendar/events.ts)
  /** My open slot on the free-time screen. */
  open: "Open",
  /** A partner's open time I could match: "Lexie is open", "Lexie and Owen are open". */
  isOpen: (names: string, many: boolean) => `${names} ${many ? "are" : "is"} open`,
  /** An appointment booked before titles existed. */
  noTitle: "Appointment",
  personal: "Personal",
  /** Under the title: who is with me. */
  assistingName: (name: string) => `Assisting ${name}`,
  withName: (name: string) => `with ${name}`,
  /** Who sees my open slot. */
  visibleTo: (who: string) => `Visible to: ${who}`,
  everyone: "Everyone",
  onlyMe: "Only me",
  // No open slot here (not-free-dialog)
  noOpenNamedTitle: (name: string) => `${name} Has No Open Slot`,
  noPartnerOpenTitle: "No Partner Is Open",
  noOpenNamed: (name: string) => `${name} has no open slot at this time.`,
  noPartnerOpen: "None of your partners has an open slot at this time.",
  bookWithoutNamed: (name: string) => `Book without ${name}`,
  bookWithoutPartner: "Book without a partner",
  noOpenTitle: "No Open Slot",
  noOpenMine: "You have no open slot at this time.",
  /** "To book here, [add an open slot first]." */
  addSlotFirstBefore: "To book here, ",
  addSlotFirstLink: "add an open slot first",
  addSlotFirstAfter: ".",

  // Visible To field
  visibleToLabel: "Visible To",
  allPartners: "All Partners",
  partnersWhoSee: "Partners who see it",
  onlyYouSlot: "Only you see this slot. No partner can book it with you.",

  // Procedure field
  procedure: "Procedure",
  procedurePlaceholder: "e.g. Composite filling",
  partnerSees: "Your partner and the patient see this. The procedure only: no names, no private remarks.",

  // Show panel
  show: "Show",
  someHidden: "Some things are hidden",
  openSlots: "Open Slots",
  appointments: "Appointments",
  addPartner: "Add a Partner ›",
  bothOpen: (name: string) => `Both open: ${name}`,
  justMine: "Just Mine",
  withPartner: (name: string) => `With ${name}`,
  withoutPartner: "Without a Partner",
  selectAll: "Select All",
  clear: "Clear",

  // Patient picker (New Appointment)
  addPatient: "Add Patient",
  partnerIsMain: (name: string) => `${name} is the main. The patient belongs to them; they add the name on their own device.`,
  newPatient: "New Patient",
  noPatientsYet: "No patients yet.",
  noPatientMatch: "No patient matches.",
  myPatientsList: "My patients",
  patientName: "Patient name",
  phone: "Phone",
  savedSynced: "Saved on this device, and sent locked to your other devices. Nobody else can read it.",
  savedNotYet: "Saved on this device. Sent locked to your other devices once this device is added.",
  lookAlike: { phone: "Same phone", name: "Same name", similarName: "Similar name" },
  alreadyIn: "Already in My Patients?",
  noNameYet: "No name yet",
  usePatient: "Use this patient",

  // Open slot dialog (free-time-dialog)
  checkDateTimes: "Please check the date and times.",
  bothOpenNow: "You're both open then now.",
  slotChanged: "Open slot changed.",
  slotExtended: "Open slot extended.",
  slotAdded: "Open slot added.",
  slotRemoved: "Open slot removed.",
  addSlot: "Add Open Slot",
  matchTitle: (name: string) => `Match ${name}'s Open Slot`,
  mySlot: "My Open Slot",
  matchText: (name: string) => `${name} has an open slot then. Open it for you too? You can shorten the times first.`,
  openToo: "I'm Open Then Too",
  saveChanges: "Save Changes",
  remove: "Remove",

  // New Appointment (booking-dialog)
  newAppointment: "New Appointment",
  myRole: "My role",
  roleMain: "Main",
  roleAssistant: "Assistant",
  noPartnerOpenOption: "No partner is open",
  checking: "Checking…",
  noPartnerOpenWithYou: "No partner is open with you at this time.",
  patient: "Patient",
  newPatientOf: (name: string) => `New patient of ${name}`,
  newPatientSub: (phone: string) => `${phone} · new patient`,
  pickAnother: "Pick another time",
  book: "Book",
  booked: (code: string | null) => (code ? `Booked ${code}.` : "Booked."),

  // The calendar screen (calendar-view)
  backToCourse: "Back to course",
  backToPatient: "Back to patient",
  appointmentGone: "That appointment isn't on the calendar anymore.",
  timeChanged: "Time changed.",
  editingSlots: "Editing your open slots",
  partnerSlotNamed: (name: string) => `${name}'s slot`,
  partnersSlot: "Partner's slot",
  tapToMatch: "(tap to match)",
  previous: "Previous",
  today: "Today",
  next: "Next",
  view: "View",
  day: "Day",
  week: "Week",
  newSlot: "New open slot",
  alreadyOpenTitle: "Already Open",
  alreadyOpen: "You already have an open slot at this time.",
  /** The key on the free-time screen. */
  shared: "Shared",
  onlyYou: "Only you",

  // Add to Calendar (lib/calendar/add-to-calendar.ts)
  /** The button's label (aria-label + tooltip when it shows as an icon). */
  addToCalendar: "Add to Calendar",
  /** Phone browser: Add to Calendar works only in the installed app. Opens the install steps. */
  installToAddToCalendar: "Install the app to add this to your calendar ›",
  /** The event's title in the user's calendar: procedure + patient code, never a name. */
  eventTitle: (procedure: string, code: string | null) => (procedure && code ? `${procedure} · ${code}` : procedure || (code ?? "")),

  // An appointment's box (appointment-dialog)
  bookingRequestTitle: (title: string) => `Booking Request · ${title}`,
  theMain: "the main",
  waitsForYou: "The patient asked for this time. It waits for your approval.",
  waitingFor: (name: string) => `Waiting for ${name} to approve.`,
  noNameHere: "No patient name on this device yet. Add it with Edit.",
  partnerOwns: (name: string) => `The patient's details are on ${name}'s device. Only ${name} can change this appointment.`,
  changesSaved: "Changes saved.",
  appointmentCancelled: "Appointment cancelled.",
  localOnly: "Name and phone are saved only on this device. Never sent to the server.",
  yesCancel: "Yes, cancel it",
  keepIt: "Keep it",
  cancelAppointment: "Cancel appointment",

  // Windows (redesign 2)
  /** Under a partner's name in "With": they have an open slot then. */
  openThen: "Open then",
  /** After a partner's name in an appointment: "Lexie Hunt · assisting". */
  isAssisting: "assisting",
  isMain: "main",
  call: "Call",
  editAppointment: "Edit Appointment",
  search: "Search",
  searchMyPatients: "Search my patients",
  onlyMeChoice: "Only Me",
  choosePartners: "Choose Partners…",
  canBookWithYou: (names: string) => `${names} can book it with you.`,
  partnerSeesOnly: "Your partner and the patient see the procedure. No names, no private remarks.",

  // Only the guide's old picture scripts still use these (docs/manual/capture); drop them when the guide is updated.
  addPatientButton: "+ Add Patient",
  change: "Change",
  fromList: "From List",
  newAppointmentLabel: "New appointment",

  // The + menu (calendar-view)
  add: "Add",
  bookIntoTime: "Book a patient into a time",
  changeWhenOpen: "Add or change when you're free",

  /** The week view's short weekday over each day, from the browser's own name ("Sun"). */
  weekdayShort: (name: string) => name,
};

export const he: HebrewOf<typeof en> = {
  with: "עם",
  noPartner: "בלי שותף",
  length: "משך",
  duration: (h: number, m: number) => (h === 0 ? `${m} דק׳` : m === 0 ? `${h} שע׳` : `${h} שע׳ ${m} דק׳`),
  nameInTitle: "נראה ששם הטיפול כולל שם של מטופל. יש לכתוב רק את הטיפול.",

  open: "פנוי",
  isOpen: (names: string) => `זמן פנוי של ${names}`,
  noTitle: "תור",
  personal: "אישי",
  assistingName: (name: string) => ({ m: `מסייע ל${name}`, f: `מסייעת ל${name}`, n: `בסיוע ל${name}` }),
  withName: (name: string) => `עם ${name}`,
  visibleTo: (who: string) => `גלוי ל: ${who}`,
  everyone: "כולם",
  onlyMe: "רק לי",
  noOpenNamedTitle: (name: string) => `אין ל${name} חלון פנוי`,
  noPartnerOpenTitle: "אין שותף פנוי",
  noOpenNamed: (name: string) => `אין ל${name} חלון פנוי בזמן הזה.`,
  noPartnerOpen: "לאף אחד מהשותפים שלך אין חלון פנוי בזמן הזה.",
  bookWithoutNamed: (name: string) => `קביעה בלי ${name}`,
  bookWithoutPartner: "קביעה בלי שותף",
  noOpenTitle: "אין חלון פנוי",
  noOpenMine: "אין לך חלון פנוי בזמן הזה.",
  addSlotFirstBefore: "כדי לקבוע כאן, ",
  addSlotFirstLink: "יש להוסיף קודם חלון פנוי",
  addSlotFirstAfter: ".",

  visibleToLabel: "גלוי ל",
  allPartners: "כל השותפים",
  partnersWhoSee: "שותפים שרואים אותו",
  onlyYouSlot: "החלון הזה גלוי רק לך. אף שותף לא יכול לקבוע בו תור איתך.",

  procedure: "טיפול",
  procedurePlaceholder: "למשל: סתימת קומפוזיט",
  partnerSees: "השותף והמטופל רואים את זה. יש לכתוב רק את הטיפול, בלי שמות ובלי הערות פרטיות.",

  show: "תצוגה",
  someHidden: "חלק מהפריטים מוסתרים",
  openSlots: "חלונות פנויים",
  appointments: "תורים",
  addPartner: "הוספת שותף ‹",
  bothOpen: (name: string) => `שנינו פנויים: ${name}`,
  justMine: "רק שלי",
  withPartner: (name: string) => `עם ${name}`,
  withoutPartner: "בלי שותף",
  selectAll: "בחירת הכול",
  clear: "ניקוי",

  addPatient: "הוספת מטופל",
  partnerIsMain: (name: string) => `${name} בתפקיד מטפל ראשי. המטופל שייך ל${name}, והשם יתווסף במכשיר של ${name}.`,
  newPatient: "מטופל חדש",
  noPatientsYet: "עדיין אין מטופלים.",
  noPatientMatch: "אין מטופל מתאים.",
  myPatientsList: "המטופלים שלי",
  patientName: "שם המטופל",
  phone: "טלפון",
  savedSynced: "נשמר במכשיר הזה ונשלח נעול למכשירים האחרים שלך. אף אחד אחר לא יכול לקרוא אותו.",
  savedNotYet: "נשמר במכשיר הזה. יישלח נעול למכשירים האחרים שלך אחרי שהמכשיר הזה יתווסף.",
  lookAlike: { phone: "אותו טלפון", name: "אותו שם", similarName: "שם דומה" },
  alreadyIn: "כבר ברשימת המטופלים שלי?",
  noNameYet: "ללא שם",
  usePatient: "בחירת המטופל הזה",

  checkDateTimes: "יש לבדוק את התאריך והשעות.",
  bothOpenNow: "עכשיו שניכם פנויים בזמן הזה.",
  slotChanged: "החלון הפנוי שונה.",
  slotExtended: "החלון הפנוי הוארך.",
  slotAdded: "החלון הפנוי נוסף.",
  slotRemoved: "החלון הפנוי הוסר.",
  addSlot: "הוספת חלון פנוי",
  matchTitle: (name: string) => `התאמה לחלון הפנוי של ${name}`,
  mySlot: "החלון הפנוי שלי",
  matchText: (name: string) => `ל${name} יש חלון פנוי בזמן הזה. לפתוח אותו גם לך? אפשר לקצר קודם את השעות.`,
  openToo: { m: "גם אני פנוי אז", f: "גם אני פנויה אז", n: "גם לי זה מתאים" },
  saveChanges: "שמירת השינויים",
  remove: "הסרה",

  newAppointment: "תור חדש",
  myRole: "התפקיד שלי",
  roleMain: "ראשי",
  roleAssistant: "סייע",
  noPartnerOpenOption: "אין שותף פנוי",
  checking: "בבדיקה…",
  noPartnerOpenWithYou: "אין שותף שפנוי איתך בזמן הזה.",
  patient: "מטופל",
  newPatientOf: (name: string) => `מטופל חדש של ${name}`,
  newPatientSub: (phone: string) => `${phone} · מטופל חדש`,
  pickAnother: "בחירת זמן אחר",
  book: "קביעה",
  booked: (code: string | null) => (code ? `נקבע: ${code}.` : "התור נקבע."),

  backToCourse: "חזרה לקורס",
  backToPatient: "חזרה למטופל",
  appointmentGone: "התור הזה כבר לא ביומן.",
  timeChanged: "השעה שונתה.",
  editingSlots: "עריכת החלונות הפנויים שלך",
  partnerSlotNamed: (name: string) => `החלון של ${name}`,
  partnersSlot: "חלון של שותף",
  tapToMatch: "(הקשה להתאמה)",
  previous: "הקודם",
  today: "היום",
  next: "הבא",
  view: "סוג תצוגה",
  day: "יום",
  week: "שבוע",
  newSlot: "חלון פנוי חדש",
  alreadyOpenTitle: "כבר פנוי",
  alreadyOpen: "כבר יש לך חלון פנוי בזמן הזה.",
  shared: "משותף",
  onlyYou: "רק לך",

  addToCalendar: "הוספה ליומן האישי",
  installToAddToCalendar: "להוספה ליומן האישי, יש להתקין את האפליקציה ›",
  // The code stays left-to-right inside Hebrew.
  eventTitle: (procedure: string, code: string | null) => {
    const c = code ? ltr(code) : "";
    return procedure && code ? `${procedure} · ${c}` : procedure || c;
  },

  bookingRequestTitle: (title: string) => `בקשת תור · ${title}`,
  theMain: "המטפל הראשי",
  waitsForYou: "המטופל ביקש את הזמן הזה. הבקשה ממתינה לאישור שלך.",
  waitingFor: (name: string) => `ממתין לאישור של ${name}.`,
  noNameHere: "עדיין אין שם מטופל במכשיר הזה. אפשר להוסיף אותו בעריכה.",
  partnerOwns: (name: string) => `פרטי המטופל נמצאים במכשיר של ${name}. את התור הזה אפשר לשנות רק מהחשבון של ${name}.`,
  changesSaved: "השינויים נשמרו.",
  appointmentCancelled: "התור בוטל.",
  localOnly: "השם והטלפון נשמרים רק במכשיר הזה ולא נשלחים לשרת.",
  yesCancel: "כן, לבטל",
  keepIt: "להשאיר",
  cancelAppointment: "ביטול התור",

  openThen: "יש חלון פנוי",
  isAssisting: "סייע",
  isMain: "ראשי",
  call: "חיוג",
  editAppointment: "עריכת התור",
  search: "חיפוש",
  searchMyPatients: "חיפוש במטופלים שלי",
  onlyMeChoice: "רק אני",
  choosePartners: "בחירת שותפים…",
  canBookWithYou: (names: string) => `אפשר לקבוע בו תור יחד עם ${names}.`,
  partnerSeesOnly: "השותף והמטופל רואים את הטיפול. בלי שמות ובלי הערות פרטיות.",

  addPatientButton: "+ הוספת מטופל",
  change: "החלפה",
  fromList: "מהרשימה",
  newAppointmentLabel: "תור חדש",

  add: "הוספה",
  bookIntoTime: "קביעת מטופל לזמן מסוים",
  changeWhenOpen: { m: "הוספה או שינוי של הזמנים שבהם אתה פנוי", f: "הוספה או שינוי של הזמנים שבהם את פנויה", n: "הוספה או שינוי של הזמנים הפנויים שלך" },

  // "יום א׳" is too wide for a phone's week column: "א׳".
  weekdayShort: (name: string) => name.replace(/^יום\s+/, ""),
};
