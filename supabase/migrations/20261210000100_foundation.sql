-- =============================================================================
-- Studental migration 1: foundation
--   * locked-down defaults (anon gets nothing)
--   * private schema for settings and helper functions (not exposed via the API)
--   * profiles, workspaces, members (with member limit), roles
--   * append-only audit log
--   * new user -> profile + solo workspace + default roles
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- Default privileges: deny by default.
-- Supabase normally grants every new table to anon/authenticated. We revoke that,
-- so the anonymous (logged-out) role can never touch a table, and functions are
-- not executable by anyone unless granted explicitly.
-- -----------------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;

-- The private schema is NOT in the API's exposed schemas (see config.jsonc "schemas").
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Settings mirrored from src/config/app.config.ts (written by `npm run config:sync-db`).
-- -----------------------------------------------------------------------------
create table private.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table private.app_settings enable row level security;  -- no policies: no client access

-- Read an integer setting. Fails loudly if missing, so a forgotten sync is caught.
create function private.setting_int(p_key text) returns integer
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb;
begin
  select value into v from private.app_settings where key = p_key;
  if v is null then
    raise exception 'missing app setting %, run npm run config:sync-db', p_key;
  end if;
  return (v #>> '{}')::integer;
end $$;

create function private.setting_text(p_key text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb;
begin
  select value into v from private.app_settings where key = p_key;
  if v is null then
    raise exception 'missing app setting %, run npm run config:sync-db', p_key;
  end if;
  return v #>> '{}';
end $$;

-- -----------------------------------------------------------------------------
-- Auth helpers used by every RLS policy.
-- -----------------------------------------------------------------------------

create function private.setting_bool(p_key text) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.setting_text(p_key)::boolean $$;

-- True when the current session is good enough to see workspace data:
--   * the user is logged in, and
--   * if 2FA is required (setting auth.requireMfa), they also finished 2FA ("aal2").
create function private.session_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and (not private.setting_bool('auth.requireMfa')
          or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
$$;

-- -----------------------------------------------------------------------------
-- Profiles: one per user.
-- -----------------------------------------------------------------------------
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  locale       text check (locale in ('he', 'en')),
  created_at   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Workspaces and members.
-- -----------------------------------------------------------------------------
create table public.workspaces (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  owner_user_id uuid not null references auth.users (id),
  created_at    timestamptz not null default now()
);

create type public.member_status as enum ('pending', 'active', 'removed');

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  status       public.member_status not null default 'pending',
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- A user is in at most one workspace at a time (pending or active).
-- To allow several workspaces later, drop this index.
create unique index workspace_members_one_workspace_per_user
  on public.workspace_members (user_id)
  where status in ('pending', 'active');

-- True if the current user is an ACTIVE member of the workspace (and the session is ok).
-- security definer: reads workspace_members without triggering its own RLS (avoids recursion).
create function private.is_active_member(p_workspace_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  )
$$;

-- True if the current user shares an active workspace with p_user_id (or is that user).
create function private.shares_workspace_with(p_user_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and (
    p_user_id = auth.uid() or exists (
      select 1
      from public.workspace_members mine
      join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
      where mine.user_id = auth.uid() and mine.status = 'active'
        and theirs.user_id = p_user_id and theirs.status = 'active'
    )
  )
$$;

-- Member limit: an active member may only be added while the workspace is below
-- the configured maximum. The workspace row is locked first, so two approvals at
-- the same moment can't both slip through.
create function private.enforce_member_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_max    integer := private.setting_int('members.max');
  v_active integer;
begin
  if new.status <> 'active' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' then
    return new;  -- already counted
  end if;

  perform 1 from public.workspaces where id = new.workspace_id for update;

  select count(*) into v_active
  from public.workspace_members
  where workspace_id = new.workspace_id and status = 'active' and user_id <> new.user_id;

  if v_active >= v_max then
    raise exception 'workspace member limit reached (max %)', v_max
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger workspace_members_limit
  before insert or update of status on public.workspace_members
  for each row execute function private.enforce_member_limit();

-- The last active member can't be set to removed/pending (the workspace would be orphaned).
create function private.keep_one_active_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'active' and new.status <> 'active' and not exists (
    select 1 from public.workspace_members
    where workspace_id = old.workspace_id and status = 'active' and user_id <> old.user_id
  ) then
    raise exception 'a workspace must keep at least one active member'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger workspace_members_keep_one
  before update of status on public.workspace_members
  for each row execute function private.keep_one_active_member();

-- -----------------------------------------------------------------------------
-- Roles per workspace. counts_as says how a role counts toward requirements.
-- -----------------------------------------------------------------------------
create type public.role_counts_as as enum ('main', 'assistant');

create table public.workspace_roles (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key          text not null check (key ~ '^[a-z][a-z0-9_]{0,30}$'),
  label        text not null check (char_length(label) between 1 and 40),
  counts_as    public.role_counts_as not null,
  unique (workspace_id, key)
);

-- -----------------------------------------------------------------------------
-- Audit log: append-only. Written only through private.write_audit().
-- No one can update or delete rows, not even the table owner (trigger below).
-- Never put patient names/phones in metadata.
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id            bigint generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  actor_user_id uuid,          -- null = system (e.g. scheduled purge, public booking)
  workspace_id  uuid,
  action        text not null check (action ~ '^[a-z_]{1,40}$'),  -- view, create, update, delete, purge…
  entity        text not null check (entity ~ '^[a-z_]{1,40}$'),  -- patient, appointment…
  entity_id     text,
  metadata      jsonb not null default '{}'::jsonb
);
create index audit_log_workspace_time on public.audit_log (workspace_id, occurred_at desc);

create function private.audit_log_is_append_only() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only' using errcode = 'insufficient_privilege';
end $$;

create trigger audit_log_no_update_delete
  before update or delete on public.audit_log
  for each row execute function private.audit_log_is_append_only();
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function private.audit_log_is_append_only();

create function private.write_audit(
  p_action text, p_entity text, p_entity_id text,
  p_workspace_id uuid default null, p_metadata jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_user_id, workspace_id, action, entity, entity_id, metadata)
  values (auth.uid(), p_workspace_id, p_action, p_entity, p_entity_id, coalesce(p_metadata, '{}'::jsonb))
$$;

-- -----------------------------------------------------------------------------
-- New user: create profile, solo workspace, default roles, active membership.
-- -----------------------------------------------------------------------------
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(new.email, '@', 1),
    'Student'
  );
  v_workspace_id uuid;
begin
  v_name := left(v_name, 80);

  insert into public.profiles (user_id, display_name) values (new.id, v_name);

  insert into public.workspaces (name, owner_user_id)
  values (v_name, new.id)
  returning id into v_workspace_id;

  insert into public.workspace_roles (workspace_id, key, label, counts_as) values
    (v_workspace_id, 'main', 'Main', 'main'),
    (v_workspace_id, 'assistant', 'Assistant', 'assistant');

  insert into public.workspace_members (workspace_id, user_id, status)
  values (v_workspace_id, new.id, 'active');

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Row-level security. Every policy requires private.session_ok().
-- Writes to workspaces/members/roles go through server functions (Milestone 2),
-- so clients get read access only.
-- -----------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_roles   enable row level security;
alter table public.audit_log         enable row level security;

revoke all on public.profiles, public.workspaces, public.workspace_members,
              public.workspace_roles, public.audit_log from anon, authenticated;

grant select, update (display_name, locale) on public.profiles to authenticated;
grant select on public.workspaces, public.workspace_members, public.workspace_roles to authenticated;
-- audit_log: no grants to clients at all.

create policy profiles_select on public.profiles for select to authenticated
  using (private.shares_workspace_with(user_id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (private.session_ok() and user_id = auth.uid())
  with check (user_id = auth.uid());

create policy workspaces_select on public.workspaces for select to authenticated
  using (private.is_active_member(id));

create policy workspace_members_select on public.workspace_members for select to authenticated
  using (private.is_active_member(workspace_id));

create policy workspace_roles_select on public.workspace_roles for select to authenticated
  using (private.is_active_member(workspace_id));

-- Helper functions: callable by logged-in users (needed inside RLS), never by anon.
revoke execute on all functions in schema private from public, anon;
grant execute on function private.session_ok(), private.is_active_member(uuid),
  private.shares_workspace_with(uuid) to authenticated;
