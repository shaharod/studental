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

1. **Scheduling with a partner.** Students work in pairs. In each patient visit one is the **MAIN** (treating) student and the other is the **ASSISTANT**. Both need an open slot at the same time, and both need to see the same schedule.
2. **Tracking requirements.** Every course demands a set number of treatments (for example, "6 fillings as main, 4 as assistant") before the student can finish it. Students usually track this in notebooks or spreadsheets and only find out late in the term that they are behind.

Studental puts both in one place: a calendar the two partners share, which knows who is treating and who is assisting in each visit. It is also built so that **the server can never read patient names and phone numbers.**

## What it does today

### One shared calendar for the pair
The point of the app: the two partners plan their patients **together**, in times they both marked as open.

- **Open slots.** Each student marks the times they can see patients. The **Open slots** screen shows my slots (tap to change or remove, drag to move or resize) and my partner's slots dashed, so I can match them with one tap ("I'm open then too"). **Copy last week** copies last week's slots into the week shown.
- **The everyday calendar** shows only what I act on: **green** where we are both open (a patient can come with both of us), **pale grey** where only I am, and my appointments in dark grey (filled = my patient, outlined = I assist). A small key hides or shows each color.
- **Booking.** Tap green to book a patient with both of us. Tapping elsewhere asks first: book without my partner (in my own open slot), or book with my partner (where only they are open, which opens that time for me too). Where neither of us is open, there is nothing to book: add an open slot first. There are no private bookings outside open slots.
- Every appointment is titled with its **procedure** (for example, "Root canal"), with suggestions from procedures used before. The app won't save a title that contains one of your patients' names.
- The database itself refuses double-bookings and appointments outside the students' open slots, so mistakes can't slip through even if two phones act at once.
- Tapping an appointment opens a summary: when, which patient, and who is main and who is assisting. **Only the student whose patient it is can edit, move or cancel it.** The database enforces this too.
- Week view (all 7 days) or Day view; swipe sideways for the next or previous week. Changes made by your partner appear on your phone automatically.

<!-- SCREENSHOT: week view with free time colors and appointments
![Week view](docs/screenshots/calendar-week.png)
-->

### Home: today at a glance
- The app opens on **Home**: today's appointments on top (names and phones from the device, tap to call, tap for the patient page; with none today, the next one), and each course's progress below, with how many past appointments wait for review.
- Tabs: **Home · Calendar · My Patients · Courses · Account**.

### Patients stay private: names never readable by the server
- The shared calendar works with a random **patient code** such as `P-7K2M`. Your partner, and any device of yours without the name, sees only the code.
- The name and phone live on the devices of the student who owns the patient. **Sync between my own devices** (phone and computer) sends them only **locked with a recovery key** that never leaves those devices; the server, and the operator, hold no key.
- **My Patients:** a list with search (tap a phone to call), a **page per patient** with their appointments, editing, and deleting (with their upcoming appointments if needed).
- **No duplicates:** booking a new patient who looks like one you have (same phone, same name, a typo) asks "Already in My Patients?". **Find Duplicates** lists look-alike pairs and merges them; **Find Similar** on a patient's page shows that patient's look-alikes.
- **Export to Excel:** a readable file with a Patients sheet and an Appointments sheet, built on the device so names never reach the server.

<!-- SCREENSHOT: the same appointment on my phone (name) and on my partner's phone (code)
![Names vs codes](docs/screenshots/names-vs-codes.png)
-->

### Courses and requirements
- Each student keeps their own courses (personal: the partner sees none of it). A course has requirements: a procedure, how many, and whether it counts as main, assistant or either. Progress shows as "N of M" with a bar.
- Past appointments **wait for review** under the matching requirement: **Count | Skip**; nothing counts on its own. Unmatched ones wait under "Other procedures". An appointment can also be linked to a course when booking.
- **This Week** on a course page shows its upcoming appointments; **"N done"** lists what was counted and opens it on the calendar.

<!-- SCREENSHOT: progress screen for a course
![Progress screen](docs/screenshots/progress.png)
-->

### An app on the phone, online
- **Install as an app:** add Studental to the home screen on iPhone or Android; it opens full screen with its own icon. No app store needed.
- **Online test version** (EU: Vercel in Dublin, Supabase in Ireland), used with made-up patient names only until launch.

## Coming next

- **Account:** a backup and restore for what lives only on your devices, and adding a device by scanning a QR code.
- **Feedback from the first real user** (a dental student, with her clinic partner), which decides personal events, what the partner's own appointments look like, and more.
- **Partner invites** with a single-use code the owner approves, and a codes-only view on the computer.
- **Booking links:** the student enters the patient's details on their own device and sends a link; the patient only picks a time.
- **Month and year views**, and **Hebrew** (right-to-left) as a language option.
- **Before launch:** security headers, a security review, and a legal checklist.

## Status

Studental is in active development and not yet used with real patients.

| Milestone | Scope | Status |
|---|---|---|
| M1 | The basics, in stages: A calendar and foundation, B patients (sync, My Patients, export, duplicates), C Home, D courses and review, E account (welcome message, Account Settings screens, recovery sheet) | A–E done and live |
| M2 | Partner invites, partner and patient visibility, computer view (codes only), booking links, weekly template | Planned |
| M4 | Month and year views, Hebrew | Planned |
| M5 | Security headers and review, documentation, pre-launch and legal checklist | Planned |

(M3, courses, moved into M1 as stage D.)

The full plan, including the data model and the reasoning behind each decision, is in [`docs/PLAN.md`](docs/PLAN.md).

## How it's built

- **[Next.js](https://nextjs.org/)** (TypeScript) with **Tailwind CSS**: one app for both the screens and the server code. Hosted on **Vercel** in the EU (Dublin).
- **[Supabase](https://supabase.com/)** (Postgres, EU region: Ireland) for the shared calendar and login.
- **FullCalendar** for the calendar views. Patient names are kept in the device's own browser storage (IndexedDB), and synced between my devices only locked (AES-GCM) with my own recovery key.

Some engineering choices I'm proud of:

- **Privacy by design.** The server never gets a readable name: the shared calendar works entirely with patient codes, and the only copy of the names it stores is locked with a key that stays on the student's devices. No one at Studental holds a key.
- **The database enforces the rules.** No double-booking is guaranteed by a Postgres exclusion constraint per student, and "every student in a visit must have an open slot" by a trigger. Not just by the screens.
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
npm run test:e2e  # end-to-end tests (Playwright; starts the app if it isn't running)
npm run typecheck # TypeScript types
npm run lint      # code style checks
```

## Project layout

```
src/app/              screens (calendar, patients, account, login)
src/components/       calendar and dialog components
src/lib/              shared logic (open-slot math, on-phone patient list, installable app)
src/server/           server-only logic (login, calendar actions)
src/config/           central configuration
supabase/migrations/  database schema, security rules and triggers
supabase/tests/       database tests
docs/                 plan and configuration reference
```

## About this project

I built Studental using **[Claude Code](https://claude.com/claude-code)**, Anthropic's AI coding agent. I defined the problem, made the product and design decisions, and tested each step on my phone. Claude Code planned the architecture with me and wrote the code, tests and database migrations. Along the way the plan changed: I decided patient names should never go through the web at all, and the design was reworked around that.
