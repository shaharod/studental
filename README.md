# Studental

**A shared calendar and requirement tracker for dental students working in pairs.**

> Built by me with [Claude Code](https://claude.com/claude-code).
> I designed the product, made the decisions and reviewed every change; Claude Code wrote the code under my direction.

<!-- SCREENSHOT: hero image of the calendar on a phone
![Studental calendar](docs/screenshots/hero.png)
-->

---

## Why Studental exists

Clinical training in dental school runs on two things that are hard to juggle at the same time:

1. **Scheduling with a partner.** Students work in pairs. In each patient visit one is the **MAIN** (treating) student and the other is the **ASSISTANT**. Both need to be free at the same time, and both need to see the same schedule.
2. **Tracking requirements.** Every course demands a set number of treatments (for example, "6 fillings as main, 4 as assistant") before the student can finish it. Students usually track this in notebooks or spreadsheets and only find out late in the term that they are behind.

Studental puts both in one place: a calendar the two partners share, which knows who is treating and who is assisting in each visit. It is also built so that **patient names and phone numbers never leave the student's own phone.**

## What it does today

### One shared calendar for the pair
- Each student marks the times they are free. The calendar colors the time where only you are free, only your partner is free, and where **both** of you are free.
- Book a patient appointment by tapping a free time, then drag to move it or stretch it to change its length. New free time and appointments start at one hour, and the calendar opens in week view.
- Every appointment is titled with its **procedure** (for example, "Root canal"), with suggestions from procedures you've used before. The app won't save a title that contains one of your patients' names.
- The database itself refuses double-bookings and appointments outside a partner's free time, so mistakes can't slip through even if two phones act at once.
- If you tap a time you're not free but your partner is, you can **book with your partner**, which marks you free in the same step, or book a **private** appointment that only you see. If neither of you is free, you can still book a private one.
- Tapping an appointment opens a summary: when, which patient, and who is main and who is assisting. **Only the student whose patient it is can edit, move or cancel it.** The database enforces this too.
- Each appointment shows the procedure and the initials of the two students in it, main first. Changes made by your partner appear on your phone automatically.

<!-- SCREENSHOT: week view with free time colors and appointments
![Week view](docs/screenshots/calendar-week.png)
-->

### Patients stay private: names only on your phone
- The server never receives a patient's name or phone number. It stores only a random **patient code** such as `P-7K2M`.
- The name and phone are saved only on the phone of the student who owns the patient. That phone shows the name; your partner, and any other device, sees only the code.
- The **Patients** page lists your patients (name, code, and a phone number you can tap to call), with search and editing. Because the names live on the phone, it also lets you save a backup file to a folder of your choice (Files, iCloud, Google Drive) and load it back. The backup is an **Excel file** anyone can open and read, but it is read-only: a changed file won't load.

<!-- SCREENSHOT: the same appointment on my phone (name) and on my partner's phone (code)
![Names vs codes](docs/screenshots/names-vs-codes.png)
-->

## Coming next

- **Install as an app.** Add Studental to the home screen on iPhone or Android, where it opens full screen with its own icon. No app store needed.
- **Online version** so both partners can use it anywhere, not only on home Wi-Fi, followed by testing with a first real user.
- **A daily overview:** today's patients with their phone numbers, and today's schedule as a PDF.
- **Partner invites** with a single-use code the owner approves, and a codes-only view on the computer.
- **Booking links:** the student enters the patient's details on their own phone and sends a link; the patient only picks a time.
- **Courses and requirements:** each student keeps their own courses and required treatments. After a visit, a "to log" list asks what was done, and a progress screen shows what's done, what's already booked, and what's still missing per course.
- **Month and year views**, and **Hebrew** (right-to-left) as a language option.

<!-- SCREENSHOT: progress screen for a course (when built)
![Progress screen](docs/screenshots/progress.png)
-->

## Status

Studental is in active development and not yet used with real patients.

| Milestone | Scope | Status |
|---|---|---|
| M1 | Login, free time, shared calendar with patient codes, names kept on the phone with backup, booking, drag and resize, install as an app, online version | In progress: the calendar and the on-phone patient list are done and passed a phone test; app install and online version are next |
| M2 | Partner invites, computer view (codes only), booking links | Planned |
| M3 | Courses, requirements, logging visits, progress | Planned |
| M4 | Month and year views, Hebrew | Planned |
| M5 | Security review, documentation, pre-launch checklist | Planned |

The full plan, including the data model and the reasoning behind each decision, is in [`docs/PLAN.md`](docs/PLAN.md).

## How it's built

- **[Next.js](https://nextjs.org/)** (TypeScript) with **Tailwind CSS**: one app for both the screens and the server code. To be hosted on **Vercel** in the EU.
- **[Supabase](https://supabase.com/)** (Postgres, EU region) for the shared calendar and login.
- **FullCalendar** for the calendar views. Patient names are kept in the phone's own browser storage (IndexedDB).

Some engineering choices I'm proud of:

- **Privacy by design.** Instead of encrypting patient data on a server, the server simply never gets it. The shared calendar works entirely with patient codes.
- **The database enforces the rules.** No double-booking is guaranteed by a Postgres exclusion constraint per student, and "both students must be free" by a trigger. Not just by the screens.
- **Every table is locked down** with row-level security, so one pair can never read another pair's data. Automated database tests prove it.
- **No hard-coded numbers.** Appointment lengths, the time grid, member limits, lockout rules and so on live in one config file, [`src/config/app.config.ts`](src/config/app.config.ts), and can be overridden with `STUDENTAL_*` environment variables. Tests read the config instead of fixed values.
- **Tested at three levels:** unit tests (Vitest), database tests (pgTAP) and end-to-end browser tests (Playwright).

## Running it locally

Requirements: Node.js and Docker (or OrbStack on a Mac).

```bash
npm install
npx supabase start            # local Postgres + Auth in Docker
cp .env.example .env.local    # fill in values from: npx supabase status -o env
npm run db:reset              # sync config to the DB and apply migrations
npm run dev                   # http://localhost:3000
```

On a phone on the same Wi-Fi: `npm run dev:lan` prints the address to open. Until partner invites exist,
`npm run dev:pair -- a@example.com b@example.com` links two local accounts as partners (local database only).

Tests:

```bash
npm test          # unit tests (Vitest)
npm run test:db   # database tests (pgTAP)
npm run test:e2e  # end-to-end tests (Playwright)
```

## Project layout

```
src/app/              screens (calendar, patients, account, login)
src/components/       calendar and dialog components
src/lib/              shared logic (free-time math, on-phone patient list)
src/server/           server-only logic (login, calendar actions)
src/config/           central configuration
supabase/migrations/  database schema, security rules and triggers
supabase/tests/       database tests
docs/                 plan and configuration reference
```

## About this project

I built Studental using **[Claude Code](https://claude.com/claude-code)**, Anthropic's AI coding agent. I defined the problem, made the product and design decisions, and tested each step on my phone. Claude Code planned the architecture with me and wrote the code, tests and database migrations. Along the way the plan changed: I decided patient names should never go through the web at all, and the design was reworked around that.
