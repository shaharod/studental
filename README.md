# Studental

**A scheduling and requirement-tracking web app for dental students.**

> Built by me with [Claude Code](https://claude.com/claude-code).
> I designed the product, made the decisions and reviewed every change; Claude Code wrote the code under my direction.

<!-- SCREENSHOT: hero image of the main calendar view
![Studental calendar](docs/screenshots/hero.png)
-->

---

## Why Studental exists

Clinical training in dental school runs on two things that are hard to juggle at the same time:

1. **Scheduling with a partner.** Students work in pairs. In each patient visit one is the **MAIN** (treating) student and the other is the **ASSISTANT**. Both need to be free, both need to know about the appointment, and patients need an easy way to book.
2. **Tracking requirements.** Every course demands a set number of treatments (for example, "6 fillings as main, 4 as assistant") before the student can finish it. Students usually track this in notebooks or spreadsheets and only find out late in the term that they are behind.

Studental puts both in one place. The calendar knows who is treating, who is assisting, and which course and treatment each visit is for. Progress toward each course's requirements is then calculated automatically, both from what has already been done and from what is already booked.

## What it does

### Shared calendar for partners
- A shared calendar for a pair of students (a **workspace**), with day, week, month and year views.
- Each student marks the dates and hours they are available. The calendar shows each person's availability, the time when *both* are free, and existing appointments in different colors.
- Book, drag to move, and drag to resize appointments. The database itself refuses double-bookings and visits outside a partner's availability, so mistakes can't slip through.
- **Personal events** (a private block, solo work) belong only to their creator. The partner sees them as an opaque "busy" block.

<!-- SCREENSHOT: week view with availability and appointments
![Week view](docs/screenshots/calendar-week.png)
-->

### Public booking links for patients
- Each student gets a personal booking link to send to patients.
- The patient sees only start times where a full appointment fits in the pair's shared free time, enters a name and phone number, and books. No account needed.
- Every booking comes with a private cancellation link for the patient.
- Protected by a CAPTCHA and rate limiting.

<!-- SCREENSHOT: public booking page on a phone
![Public booking page](docs/screenshots/booking-page.png)
-->

### Courses, requirements and progress
- Each student keeps their own courses, the requirements for each course, and a catalog of treatment types.
- When booking a visit, each participant picks which of *their own* courses and planned treatments it counts toward. The main student and the assistant can count the same visit toward different courses.
- After the visit, a "to log" list asks what actually happened (treatments done, no-show or cancelled).
- The progress screen shows, per course:
  - **Done:** what has been logged.
  - **Registered:** done plus everything already booked.
  - **Projected to a date:** what will be complete by a chosen date if the bookings go ahead.
  - **Left:** what is still missing, and which future visits have no course or treatment assigned yet.

<!-- SCREENSHOT: progress screen for a course
![Progress screen](docs/screenshots/progress.png)
-->

### Hebrew and English
The app is fully bilingual, with Hebrew (right-to-left) as the default and English as an option. Times are in Israel time and weeks start on Sunday.

<!-- SCREENSHOT: the same screen in Hebrew and in English, side by side
![Hebrew and English](docs/screenshots/languages.png)
-->

## Privacy and security

Patient names and phone numbers are treated as clinical-grade private data.

- **Encrypted at rest.** Patient name and phone are encrypted (AES-256-GCM) on the server before they ever reach the database. The key lives outside the database. Plaintext patient data is never stored.
- **Only the owner sees them.** A student's partner sees "patient of &lt;name&gt;" on the shared calendar, never the patient's details.
- **Every view is audited.** Each time patient details are decrypted, an entry is written to an append-only audit log first.
- **Mandatory two-factor authentication** (TOTP). Without completing 2FA, a session can read nothing: database row-level security checks for it on every table.
- **Limited retention.** Patient details are deleted automatically after a configurable number of days. Academic progress (counts of treatments) is kept, because it holds no patient data.
- Account lockout after repeated failed logins, idle timeout, "log out everywhere", and strict security headers.

## Status

Studental is in active development and is not yet available for real patient data.

| Milestone | Scope | Status |
|---|---|---|
| M1 | Foundation, secure login with 2FA, availability, calendar, manual booking | In progress |
| M2 | Partner invites, public booking links, patient cancellation | Planned |
| M3 | Courses, requirements, logging visits, progress, automatic data purge | Planned |
| M4 | Month/year views, full Hebrew/RTL polish, mobile, installable app (PWA) | Planned |
| M5 | Security review, documentation, pre-launch checklist | Planned |

The full plan, including the data model and the reasoning behind each decision, is in [`docs/PLAN.md`](docs/PLAN.md).

## Tech stack

- **[Next.js](https://nextjs.org/)** (App Router, TypeScript) with **Tailwind CSS**, hosted on **Vercel** (EU region).
- **[Supabase](https://supabase.com/)**: Postgres with row-level security, exclusion constraints for no-overlap, and Auth with TOTP. EU region.
- **Tests:** Vitest (unit), pgTAP (database rules and security), Playwright (end to end).

All tunable values (member limits, appointment lengths, retention periods, lockout rules and so on) live in one file, [`src/config/app.config.ts`](src/config/app.config.ts), and can be overridden with `STUDENTAL_*` environment variables.

## Running it locally

Requirements: Node.js, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase start                # local Postgres + Auth in Docker
cp .env.example .env.local    # then fill in the values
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
src/app/              pages and UI
src/server/           server-only logic (auth, encryption, audit)
src/config/           central configuration
supabase/migrations/  database schema, security rules and triggers
supabase/tests/       database tests
docs/                 plan and documentation
```

## About this project

I built Studental using **[Claude Code](https://claude.com/claude-code)**, Anthropic's AI coding agent. I defined the problem, made the product and design decisions, and reviewed the work milestone by milestone. Claude Code planned the architecture with me and wrote the code, tests and database migrations.
