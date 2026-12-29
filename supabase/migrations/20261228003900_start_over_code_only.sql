-- =============================================================================
-- Studental migration 39 (Revision 4, step 3, 2026-12-28): Start Over always needs the emailed code
-- (user's decision). A passkey is only for logging in; it no longer replaces or blocks the code.
-- Why that's enough: Start Over deletes the old names, so a stranger who gets through (password + mailbox)
-- can only wipe them, never read them; and the owner gets an email + a notification at once.
-- start_over (migration 36) still refuses when this step isn't 'ready'; it just never says 'passkey' now.
-- =============================================================================

create or replace function private.start_over_step() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from private.start_over_codes c
                 where c.session_id = private.my_session_id() and c.user_id = auth.uid()
                   and c.verified_at is not null and c.expires_at > now())
      then 'ready'
    else 'code'
  end
$$;
