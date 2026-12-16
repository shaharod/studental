# Studental User Guide

The guide for students comes in two forms, both made from the same text, and always updated together:

- **In the app:** the book icon in the header opens `/guide` (`src/app/(settings)/guide`), one scrollable page.
- **PDF:** `public/manual/Studental-User-Guide.pdf` (the download icon on that page; published with the app).
  A copy for reading here is written to `docs/manual/` (not in git).

They are built from:

- `manual.html`: the text. Each step is a `<section data-step="chapter.step">` (the future in-app tour reuses these names and texts).
  Numbers from the app's settings are written as `<span data-config="booking.pastKeepDays">30</span>` and filled in when built.
- `public/manual/shots/`: the phone screenshots, taken by the story in `capture/`.

## Rebuilding it

1. The local database runs (`npx supabase start`).
2. A production build on its own port (a dev server on :3000 is not touched):
   `npx next build && npx next start -p 3100`
3. `npm run manual:shots`: two made-up students (Meredith Grey and Cristina Yang, `@example.com`) sign up, link as partners,
   add open slots, book patients, add courses and send a booking link, taking pictures as they go (about 2 minutes).
   Each run first removes those two demo accounts from the **local** database. The test phones are blocked from the live site.
   Run it in the daytime: Home's "today" pictures use times around now.
4. `npm run manual:build`: writes the in-app text (`src/lib/guide/body.generated.ts`) AND the PDF.
   A test (`src/lib/guide/render.test.ts`) fails if `manual.html` changed without this step, or a picture is missing.

Example people are Grey's Anatomy characters; never use real names.

## Keeping it current

`docs/manual/guide-matches.txt` holds the commit the guide was last checked against. `node docs/manual/changes.ts`
lists the commits and screen files changed since then. The local `/update-manual` skill (Claude Code) uses it to update
the steps, retake the pictures, rebuild both forms, move the marker and publish.
