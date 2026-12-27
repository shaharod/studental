/**
 * Privacy Policy and Terms (L3 pages; the wording comes from the L7 legal pack).
 * DRAFT: requires legal review before launch. When either text changes, bump legal.version in
 * app.config.ts (everyone is asked to accept again) and legal.updatedOn.
 *
 * Each section: a heading and paragraphs. Plain text only (shown as-is, no HTML).
 */
export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalText = { title: string; intro: string; sections: LegalSection[] };

export const DRAFT_NOTICE = "Draft: this text is being reviewed by a lawyer and may change before launch.";

export function privacyPolicy(contactEmail: string): LegalText {
  return {
    title: "Privacy Policy",
    intro:
      "Studental is a scheduling and progress app for dental students. This page explains what we keep, why, where, and what you can do about it.",
    sections: [
      {
        heading: "Who We Are",
        paragraphs: [
          `Studental is run by its developer as a small independent project. For anything about privacy or your data, write to ${contactEmail}.`,
        ],
      },
      {
        heading: "What We Keep",
        paragraphs: [
          "Your account: your first and last name, email, password (stored only as a secure hash), and when you accepted this policy.",
          "Your calendar and studies: open slots, appointments (time, procedure, role, which partner), courses, requirements and the procedures you log, week templates, booking links you create and the requests patients send through them.",
          "Patients: the server keeps only a random patient code. Patient names and phone numbers stay on your own devices. If you turn on Sync Across My Devices, they travel locked with your recovery key, which never leaves your devices: we cannot read them.",
          "Security records: logins, failed logins and other account events (with a random id for each device, never your password), kept to protect your account.",
        ],
      },
      {
        heading: "Why",
        paragraphs: [
          "To run the app for you and your partners: show your calendar, let partners plan patients together, let patients pick a time, and track your course requirements. We don't sell your data, show ads, or use it for anything else.",
        ],
      },
      {
        heading: "Where It Is Stored, and Who Helps Us",
        paragraphs: [
          "The database (Supabase) and the app (Vercel) run in Ireland, in the European Union. When switched on, Cloudflare checks that booking requests come from a person. Emails (confirmations, password resets, login alerts) are sent through Gmail and carry only your address and a link, never patient details.",
        ],
      },
      {
        heading: "Your Partners and Patients",
        paragraphs: [
          "Partners you link with see your name and the open slots you show them, and the appointments you share. They never see your patients' names.",
          "A patient who opens your booking link sees your name, the length, address and note you wrote, and the times offered. They don't type anything; we keep only the time they pick.",
        ],
      },
      {
        heading: "How Long",
        paragraphs: [
          "Your data stays while you have an account. Security records are kept for up to 24 months. When you delete your account, everything of yours is removed from the server at once; any backup that contains it is overwritten within the backup period.",
        ],
      },
      {
        heading: "Your Rights",
        paragraphs: [
          "You can see and download your data (Account Settings → Download My Data), correct your name (Account Settings), and delete your account and everything of yours (Account Settings → Delete My Account).",
          `For anything else, or if something seems wrong, write to ${contactEmail}. You can also complain to the Privacy Protection Authority.`,
        ],
      },
    ],
  };
}

export function terms(contactEmail: string): LegalText {
  return {
    title: "Terms",
    intro: "By creating an account you agree to these terms.",
    sections: [
      {
        heading: "A Tool for Students",
        paragraphs: [
          "Studental helps you plan appointments with partners and patients, and track your course requirements. It is not a medical record, and it gives no medical advice.",
        ],
      },
      {
        heading: "Your Patients' Details Are Your Responsibility",
        paragraphs: [
          "You decide which patients you add and what you write. Follow your school's and clinic's rules on patient information. Patient names and phones live on your devices: if you lose every device and your recovery key, they are gone, and we can't bring them back.",
        ],
      },
      {
        heading: "Use It Fairly",
        paragraphs: [
          "Use your real name, keep your password to yourself, don't put web addresses or anything misleading in booking links, and don't use the app to bother or deceive anyone. We may close accounts that do.",
        ],
      },
      {
        heading: "No Guarantees",
        paragraphs: [
          "We work to keep Studental available and safe, but it is offered as is. Keep your own copy of anything you can't afford to lose (Download My Data, Export to Excel).",
        ],
      },
      {
        heading: "Changes and Contact",
        paragraphs: [
          "When these terms or the Privacy Policy change, the app asks you to accept the new version.",
          `Questions: ${contactEmail}.`,
        ],
      },
    ],
  };
}
