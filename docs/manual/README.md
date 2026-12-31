# Studental User Guide

The guide for students exists in English and Hebrew. Each comes in two forms, made from the same text, and all are always updated together:

- **In the app:** User Guide (Account menu; the sidebar on a computer) opens `/guide` (`src/app/(settings)/guide`), one scrollable page, in the user's language.
- **PDF:** `public/manual/Studental-User-Guide.pdf` and `Studental-User-Guide-Hebrew.pdf` (the download icon on that page; published with the app).
  Copies for reading here are written to `docs/manual/` (not in git).

They are built from:

- `manual.html` (English) and `manual.he.html` (Hebrew, right to left): the text, with the same steps, pictures and numbers in both (a test checks it). Each step is a `<section data-step="chapter.step">` (the future in-app tour reuses these names and texts).
  Numbers from the app's settings are written as `<span data-config="booking.pastKeepDays">30</span>` and filled in when built.
- `public/manual/shots/` (English) and `public/manual/shots/he/` (Hebrew): the phone screenshots, taken by the story in `capture/`.

## Rebuilding it

1. The local database runs (`npx supabase start`).
2. A production build on its own port (a dev server on :3000 is not touched):
   `npx next build && STUDENTAL_INSTALLED_UA_MARK=StudentalInstalled npx next start -p 3100`
3. `npm run manual:shots`, then `npm run manual:shots:he` (the same story in Hebrew; labels come from the app's text catalog): two made-up students (Meredith Grey and Cristina Yang, `@example.com`) sign up, link as partners,
   add open slots, book patients, add courses and send a booking link, taking pictures as they go (about 2 minutes per language).
   Each run first removes those two demo accounts from the **local** database. The test phones are blocked from the live site.
   Run it in the daytime: Home's "today" pictures use times around now.
4. `npm run manual:build`: writes the in-app text (`src/lib/guide/body.generated.ts`) AND the PDFs, in both languages.
   A test (`src/lib/guide/render.test.ts`) fails if a text changed without this step, or a picture is missing.

Example people are Grey's Anatomy characters; never use real names.

## Keeping it current

`docs/manual/guide-matches.txt` holds the commit the guide was last checked against. `node docs/manual/changes.ts`
lists the commits and screen files changed since then. The local `/update-manual` skill (Claude Code) uses it to update
the steps, retake the pictures, rebuild both forms, move the marker and publish.
