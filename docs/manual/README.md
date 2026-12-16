# Studental User Guide

`Studental-User-Guide.pdf` is the guide for students. It is built from:

- `manual.html`: the text. Each step is a `<section data-step="chapter.step">` (the future in-app tour reuses these names and texts).
- `shots/`: the phone screenshots, taken by the story in `capture/`.

## Rebuilding it

1. The local database runs (`npx supabase start`).
2. A production build on its own port (a dev server on :3000 is not touched):
   `npx next build && npx next start -p 3100`
3. `npm run manual:shots`: two made-up students (Meredith Grey and Cristina Yang, `@example.com`) sign up, link as partners,
   add open slots, book patients, add courses and send a booking link, taking pictures as they go (about 2 minutes).
   Each run first removes those two demo accounts from the **local** database. The test phones are blocked from the live site.
   Run it in the daytime: Home's "today" pictures use times around now.
4. `npm run manual:pdf`: writes `Studental-User-Guide.pdf`.

Example people are Grey's Anatomy characters; never use real names.
