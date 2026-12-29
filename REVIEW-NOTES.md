# Step 3 security review: notes (2026-12-28)

UNTRACKED ON PURPOSE. Never commit this file (public repo). Delete it, or move it to the gitignored docs/, before the worktree goes.
All reviews were by code reading only: nothing was run, no attack was executed.

## Where it stands
| Round | Commit | Result |
|---|---|---|
| 1 | b9488be | 1 critical (fake "step-1" device got the data key), 1 high (typed code crackable offline), 4 medium, 5 low |
| 2 | ac4c807 | Critical + high CLOSED. New: A (passkey rule bypass, high), B (old server answer applied after the lock), C-G |
| 3 | ed344ef | B-F fixed. 4 lows |
| 4 | 1630629 | Lows fixed except the hourly email limit (counted sessions, not emails); 1 rare low, 1 nit |
| 5 | 31e1d4c | Lead says the round-4 items are fixed (migration 38). NOT REVIEWED YET |

## Still open
### A. Passkey rule for Start Over (blocks merging)
- Rule: an account with an approved passkey needs a recent passkey login to Start Over (private.start_over_step).
- Gap: someone with the password + the mailbox gets a full login, and finishAddPasskey / deletePasskey (src/server/auth/passkey-actions.ts) need only requireUser().
- Reported by the lead: the user decided that an account that already has a passkey can't add another.
- STILL OPEN (user): deleting a passkey from a password login. Until that is settled the gap remains: delete the passkey, then use the emailed code, or add your own (the account then has none).
- The catch: deleting is also the only way out for someone who lost the passkey with all their devices.
- My suggestion to the user: without a passkey login, the change counts for Start Over only after a wait (about 7 days, config), with an email at once.

Check when reviewing the A change:
- "Can't add another" is enforced in the DB (passkey_approve, under a lock), not only in the action: two adds at the same time must not both pass.
- A passkey registered directly at Supabase stays unapproved.
- An approved_passkeys row whose Supabase passkey is gone: Start Over says "passkey" forever while the list shows none, and adding a new one may now be refused too. listMyPasskeys should clean these up, but not in a way that skips the deletion rule (deleting directly at Supabase must not become a shortcut).
- deletePasskey ignored a passkey_forget error.
- Adding/deleting a passkey sends an email or notice (I saw none in that file).

### Round-4 fixes to look at (31e1d4c, migration 38)
- Hourly limit: repeated sends from ONE session must reach it, and a test should show that.
- Sends table: RLS on, no grants, old rows removed, gone when the account is deleted.
- Candidates kept until a new key confirms: list is capped, cleared on "unknown".
- Deploy settings: does migration 38 need a new key?

## Deploy
- Apply supabase/app_settings.sql BEFORE the migrations: this_device reads devices.sessionsKept, and db push doesn't re-run a changed settings file. New keys as of 1630629: sessionsKept, startOverPasskeyMin, startOverCodesPerHour.
- Then migrations, then the app straight after: the old app sends no seals and is refused.
- Migration 34 wipes every device, key and locked name once (the lead reported the user's OK).

## Accepted / known limits
- A broken-into Vercel, injected page scripts.
- A removed device may know every other device's secret S (it could open the boxes while approved, and S never changes). With later write access to the database it can forge tags. Documented, not fixed.
- Someone with a full login can use up the hourly Start Over emails and delay a real one.
- A database attacker can always delete rows (names lost, not read).
- Start Over also wipes the names on the person's other devices.

## Not reviewed in depth
Second-device banner UI, QR scanner, offline/service worker.
Test I suggested and haven't seen: e2e that delays the getThisDevice answer across Start Over (finding B).
