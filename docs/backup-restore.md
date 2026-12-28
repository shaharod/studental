# Backups, Keep-Awake and Restore

The online database gets a locked backup every night, and a small "keep awake" ping twice a week
(the free Supabase plan pauses a database after 7 quiet days). Both run as GitHub Actions in a
**separate private repository**, not in this public one: artifacts of a public repository can be
downloaded by anyone with a GitHub account, and GitHub stops scheduled workflows of a public
repository after 60 days without commits.

The workflow files live here as templates: `scripts/backup/workflows/backup.yml` and
`keep-awake.yml`. Their schedule and retention repeat `backup.*` in `src/config/app.config.ts`;
a unit test checks that they match. After changing one, change the other and copy the file
to the backups repository again.

## What a backup contains

One file per night, `studental-backup-<date>.tar.gz.gpg`, locked with AES-256 and a passphrase.
It is kept for `backup.keepDays` days. Inside:

| File | What |
|---|---|
| `data.sql` | All rows of the `auth`, `public` and `private` schemas: accounts, calendars, patient codes, locked patient records, courses, audit log, settings. This is what a restore loads. |
| `migrations.txt` | The migrations the database had, so you know which version of the app's `supabase/migrations` to use. |
| `schema.sql`, `roles.sql` | Reference only. Don't restore from `schema.sql`: it leaves out the triggers on `auth.users`, so new sign-ups would get no profile. |

Patient names and phones are not in it in readable form. The server only ever has them locked
with each owner's data key, which only the owner's devices can open.

## One-time setup (the owner)

1. **Passphrase.** Make a passphrase of 6 or more random words (a password manager can
   generate one). Keep it in your password manager. Without it the backups can't be opened, and
   nobody can recover it.
2. **Database address.** Supabase dashboard → the project → **Connect** → **Session pooler** →
   copy the URI and put the database password in it. Use the Session pooler: GitHub's machines
   can't reach the direct address (IPv6 only).
3. **Private repository.** GitHub → **New repository** → name e.g. `studental-backups` →
   **Private** → Create.
4. **Workflows.** In the new repository, add the two files under `.github/workflows/`
   (`backup.yml` and `keep-awake.yml`, copied unchanged from `scripts/backup/workflows/`).
5. **Secrets.** The new repository → **Settings → Secrets and variables → Actions → New
   repository secret**:
   - `SUPABASE_DB_URL` = the URI from step 2
   - `BACKUP_PASSPHRASE` = the passphrase from step 1
6. **First run.** **Actions → Nightly backup → Run workflow**. When it is green, open the run and
   check that a `studental-backup-…` artifact is listed. Do the same for **Keep awake**.

Without the secrets both workflows finish green with a notice that says what is missing.

## Restore

Restore into a **new, empty** Supabase project (or an empty local one for a trial). The idea:
build the database from the app's migrations (they create every table, function and trigger),
then load the rows from `data.sql`.

You need: the backup file, the passphrase, the Supabase CLI, `psql` and `gpg`. On a Mac without
them, both can run in Docker (the trial below used `ubuntu:24.04` for gpg and the database
container's own `psql`).

1. **Download** the artifact from the backups repository (Actions → the run → Artifacts), unzip it.
2. **Unlock**:
   ```sh
   gpg --batch --pinentry-mode loopback --passphrase-fd 3 \
       -d studental-backup-<date>.tar.gz.gpg 3< <(printf %s "$PASSPHRASE") | tar -xzf - -C restored
   ```
   Keep `restored/` private and delete it when done: it holds the readable database.
3. **App version.** Check out the commit of this repository whose `supabase/migrations` ends at
   the last line of `migrations.txt` (normally the current `main`).
4. **Build the empty database from the migrations**, without the seed (settings come from the
   backup):
   ```sh
   npx supabase link --project-ref <new project ref>
   npx supabase db push
   ```
5. **Load the rows** (Supabase's documented way; `replica` turns triggers off while loading, so
   nothing is created twice):
   ```sh
   psql "<new project's Session pooler URI>" --single-transaction -v ON_ERROR_STOP=1 \
        -c "SET session_replication_role = replica" -f restored/data.sql
   ```
   Everything loads in one transaction: if anything fails, nothing is changed.
6. **Settings.** The backup brings `private.app_settings`. If the app version from step 3 is
   newer than the backup, also apply the current settings:
   `npx supabase db query --remote --yes -f supabase/app_settings.sql`.
7. **Point the app at it.** In Vercel, change `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` to the new project, set the
   auth settings again (`npx supabase config push`, SMTP in the dashboard), redeploy.
8. **Check**: log in with a test account, open the calendar, sign up a new test account (it
   must get a profile), then delete it.
9. **Record it** in the audit trail of the security procedure (when, which backup, why, result).

## Trial restore (2026-12-22, local)

A local trial of steps 2–8, done while building L4 with the same CLI commands as the workflow:

- Dumped the local database (5,803 accounts, 3,707 appointments, 3,632 patient codes, 1,100
  audit rows); locked and unlocked it with gpg AES-256; a wrong passphrase was refused; the
  unlocked files were byte-for-byte the same.
- **First attempt, Supabase's plain roles + schema + data restore:** loaded, but the restored
  database had **no triggers on `auth.users`**, because the schema dump leaves out the `auth`
  schema. Also, `storage.buckets_vectors` refused the data load. → The workflow now dumps data
  only for `auth`, `public` and `private` (the app uses no file storage), and the restore builds
  the schema from the migrations.
- **Second attempt, migrations + `data.sql`** (this document's steps), into a second, empty
  local Supabase on other ports: no errors; every count matched the source (accounts,
  identities, profiles, calendars, appointments, patients, audit rows, settings); a test account
  logged in; a new sign-up got its profile (the triggers work); a new audit row was written (the
  counters continue after the restored rows).
- The throwaway database and the dump files were deleted afterwards.

Not yet tried: a restore from a real nightly backup into a new hosted project. Do that once
after the backups repository is set up, and write the result here.
