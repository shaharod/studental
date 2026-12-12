-- Courses, requirements and logged procedures (stage D1): personal, mine only.
begin;
select plan(20);

select private.setting_int('courses.maxRequiredCount') as max_count \gset
select private.setting_int('courses.nameMaxLength') as name_max \gset

-- Alice and Bob share a workspace (partners); Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

-- 1. Alice makes a course with two requirements and logs a procedure.
select tests.act_as(:'alice');
insert into public.courses (name) values ('  Operative 4  ') returning id as course \gset
select is((select name from public.courses where id = :'course'), 'Operative 4', 'the name is trimmed');
select is((select user_id from public.courses where id = :'course'), :'alice'::uuid, 'the course is Alice''s');
insert into public.requirements (course_id, procedure, required_count, counts_as)
  values (:'course', 'Composite filling', 5, 'main') returning id as req_main \gset
insert into public.requirements (course_id, procedure, required_count)
  values (:'course', 'Extraction', 3) returning id as req_any \gset
select lives_ok(format($$insert into public.log_entries (requirement_id, performed_on, role)
  values (%L, current_date - 1, 'main')$$, :'req_main'), 'Alice logs a filling as main');
select lives_ok(format($$insert into public.log_entries (requirement_id, performed_on, role)
  values (%L, current_date - 1, 'assistant')$$, :'req_any'), 'either: assistant counts too');

-- 2. Rules.
select throws_ok(format($$insert into public.log_entries (requirement_id, performed_on, role)
  values (%L, current_date - 1, 'assistant')$$, :'req_main'), '23514', null, 'a main-only requirement refuses assistant');
select throws_ok(format($$insert into public.log_entries (requirement_id, performed_on, role)
  values (%L, current_date + 2, 'main')$$, :'req_main'), '22023', null, 'no dates in the future');
select throws_ok($$insert into public.courses (name) values ('   ')$$, '22023', null, 'an empty name is refused');
select throws_ok(format($$insert into public.courses (name) values (%L)$$, repeat('x', :name_max + 1)),
  '22023', null, 'a too long name is refused');
select throws_ok(format($$insert into public.requirements (course_id, procedure, required_count) values (%L, 'X', %s)$$,
  :'course', :max_count + 1), '22023', null, 'a too big count is refused');
select throws_ok(format($$update public.requirements set counts_as = 'main' where id = %L$$, :'req_any'),
  '23514', null, 'narrowing the role is refused while other-role logs exist');
select throws_ok(format($$insert into public.courses (name, user_id) values ('Sneaky', %L)$$, :'bob'),
  '42501', null, 'user_id can''t be set by the client');
select tests.reset_role();

-- 3. The partner and an outsider see nothing and can't write into Alice's course.
select tests.act_as(:'bob');
select is(tests.visible_rows('public.courses'), 0::bigint, 'the partner sees no courses of Alice');
select is(tests.visible_rows('public.requirements'), 0::bigint, '... no requirements');
select is(tests.visible_rows('public.log_entries'), 0::bigint, '... no logs');
select throws_ok(format($$insert into public.requirements (course_id, procedure, required_count) values (%L, 'X', 1)$$, :'course'),
  '23503', null, 'the partner can''t add a requirement to Alice''s course');
select throws_ok(format($$insert into public.log_entries (requirement_id, performed_on, role) values (%L, current_date, 'main')$$, :'req_main'),
  '23503', null, 'the partner can''t log into Alice''s requirement');
update public.courses set name = 'Hacked' where id = :'course';
delete from public.courses where id = :'course';
select tests.reset_role();
select is((select name from public.courses where id = :'course'), 'Operative 4', 'the partner can''t rename or delete it');

select tests.act_as_anon();
select is(tests.visible_rows('public.courses'), -1::bigint, 'logged-out visitors get no access');
select tests.reset_role();

-- 4. Deleting a course takes its requirements and logs with it.
select tests.act_as(:'alice');
delete from public.courses where id = :'course';
select tests.reset_role();
select is((select count(*) from public.requirements where course_id = :'course'), 0::bigint, 'requirements are gone');
select is((select count(*) from public.log_entries where requirement_id in (:'req_main', :'req_any')), 0::bigint, 'logs are gone');

select * from finish();
rollback;
