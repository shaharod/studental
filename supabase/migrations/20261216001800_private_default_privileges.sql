-- =============================================================================
-- Studental migration 18 (security review, M2-F, 2026-12-16): new functions are not callable
-- by everyone by default.
--
-- Postgres lets EVERY role (PUBLIC) run a new function unless someone revokes it. Our
-- migrations always revoke by hand ("revoke execute on all functions in schema private ..."),
-- but a forgotten revoke would let logged-in users or visitors call a private helper.
-- Functions are created by the postgres role (the migrations' owner), so its defaults change.
--
-- Why globally and not "in schema private": Postgres can only ADD privileges per schema; the
-- PUBLIC execute right is a global default, so it can only be taken away globally. That is
-- safe here: every function the app calls in public is granted explicitly (and the public
-- schema's own defaults still give authenticated and service_role execute, as before).
-- =============================================================================

alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema private revoke execute on functions from anon, authenticated;
