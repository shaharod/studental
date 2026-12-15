-- Migration 18: a function created later is not callable by visitors or logged-in users
-- unless a migration grants it.
begin;
select plan(4);

create function private.tests_new_helper() returns integer language sql as $$ select 1 $$;
select ok(not has_function_privilege('anon', 'private.tests_new_helper()', 'execute'),
  'a new private function: visitors cannot call it');
select ok(not has_function_privilege('authenticated', 'private.tests_new_helper()', 'execute'),
  'a new private function: logged-in users cannot call it');

create function public.tests_new_function() returns integer language sql as $$ select 1 $$;
select ok(not has_function_privilege('anon', 'public.tests_new_function()', 'execute'),
  'a new public function: visitors cannot call it without a grant');
select ok(has_function_privilege('service_role', 'public.tests_new_function()', 'execute'),
  'a new public function: the server''s admin client still can');

select * from finish();
rollback;
