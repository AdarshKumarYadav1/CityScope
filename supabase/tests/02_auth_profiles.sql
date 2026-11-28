-- ============================================================================
-- Phase 2 Database Verification & Auth/Profile Trigger Test Suite
-- Runs inside a transaction that rolls back at the end (no test data persists).
-- ============================================================================

begin;

create temp table _test_results (
  id serial primary key,
  name text not null,
  expected text not null,
  actual text not null,
  passed boolean not null
) on commit drop;

-- Insert test users into auth.users so the real on_auth_user_created trigger fires
do $$
begin
  -- User 1: default metadata
  insert into auth.users (id, email, raw_user_meta_data)
  values ('44444444-4444-4444-4444-444444444444', 'u1@test.local', '{}'::jsonb);

  -- User 2: attempts role='admin' in metadata, whitespace full_name, language='hi'
  insert into auth.users (id, email, raw_user_meta_data)
  values (
    '55555555-5555-5555-5555-555555555555',
    'u2@test.local',
    '{"role":"admin","full_name":"  Asha Verma  ","language":"hi"}'::jsonb
  );

  -- User 3: invalid language='fr' and blank full_name
  insert into auth.users (id, email, raw_user_meta_data)
  values (
    '66666666-6666-6666-6666-666666666666',
    'u3@test.local',
    '{"full_name":"   ","language":"fr"}'::jsonb
  );
end $$;

-- Check 1: New user gets a profile with role 'citizen'
do $$
declare v_role text;
begin
  select role::text into v_role from public.profiles where id = '44444444-4444-4444-4444-444444444444';
  insert into _test_results (name, expected, actual, passed)
  values ('1. New user gets profile with role citizen', 'citizen', coalesce(v_role, 'NULL'), v_role = 'citizen');
end $$;

-- Check 2: Signup metadata with role 'admin' still gives 'citizen'
do $$
declare v_role text;
begin
  select role::text into v_role from public.profiles where id = '55555555-5555-5555-5555-555555555555';
  insert into _test_results (name, expected, actual, passed)
  values ('2. Metadata role admin still gives citizen', 'citizen', coalesce(v_role, 'NULL'), v_role = 'citizen');
end $$;

-- Check 3: full_name is taken from metadata and trimmed (blank becomes null)
do $$
declare v_name2 text; v_name3 text;
begin
  select full_name into v_name2 from public.profiles where id = '55555555-5555-5555-5555-555555555555';
  select full_name into v_name3 from public.profiles where id = '66666666-6666-6666-6666-666666666666';
  insert into _test_results (name, expected, actual, passed)
  values (
    '3. full_name trimmed and blank becomes null',
    'u2=Asha Verma, u3=NULL',
    format('u2=%s, u3=%s', coalesce(v_name2, 'NULL'), coalesce(v_name3, 'NULL')),
    (v_name2 = 'Asha Verma' and v_name3 is null)
  );
end $$;

-- Check 4: language 'hi' is kept, invalid 'fr' falls back to 'en'
do $$
declare v_lang2 text; v_lang3 text;
begin
  select language::text into v_lang2 from public.profiles where id = '55555555-5555-5555-5555-555555555555';
  select language::text into v_lang3 from public.profiles where id = '66666666-6666-6666-6666-666666666666';
  insert into _test_results (name, expected, actual, passed)
  values (
    '4. language hi kept, invalid fr falls back to en',
    'u2=hi, u3=en',
    format('u2=%s, u3=%s', coalesce(v_lang2, 'NULL'), coalesce(v_lang3, 'NULL')),
    (v_lang2 = 'hi' and v_lang3 = 'en')
  );
end $$;

-- Check 5: Citizen cannot insert or delete a profile row
do $$
declare v_blocked int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    insert into public.profiles (id, full_name) values ('77777777-7777-7777-7777-777777777777', 'Fake');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    delete from public.profiles where id = '44444444-4444-4444-4444-444444444444';
  exception when others then v_blocked := v_blocked + 1; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('5. Citizen cannot insert or delete profile', '2 blocked', v_blocked || ' blocked', v_blocked = 2);
end $$;

-- Check 6: Citizen still cannot change role, and can still update full_name and language
do $$
declare v_role_blocked boolean := false; v_upd_ok boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    update public.profiles set role = 'admin' where id = '44444444-4444-4444-4444-444444444444';
  exception when others then v_role_blocked := true; end;

  update public.profiles set full_name = 'Updated User', language = 'hi' where id = '44444444-4444-4444-4444-444444444444';
  v_upd_ok := found;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '6. Citizen cannot change role, can update full_name & language',
    'role_blocked=true, upd_ok=true',
    format('role_blocked=%s, upd_ok=%s', v_role_blocked, v_upd_ok),
    (v_role_blocked and v_upd_ok)
  );
end $$;

-- Check 7: authenticated has no INSERT, UPDATE or DELETE on issues_public
do $$
declare v_has_write boolean;
begin
  v_has_write := has_table_privilege('authenticated', 'public.issues_public', 'INSERT,UPDATE,DELETE');
  insert into _test_results (name, expected, actual, passed)
  values ('7. authenticated has no write privileges on issues_public', 'false', v_has_write::text, not v_has_write);
end $$;

-- Check 8: handle_new_user() cannot be executed by anon or authenticated
do $$
declare v_anon_exec boolean; v_auth_exec boolean;
begin
  v_anon_exec := has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE');
  v_auth_exec := has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE');
  insert into _test_results (name, expected, actual, passed)
  values (
    '8. handle_new_user() not executable by anon or authenticated',
    'anon=false, auth=false',
    format('anon=%s, auth=%s', v_anon_exec, v_auth_exec),
    (not v_anon_exec and not v_auth_exec)
  );
end $$;

select check_id, name, expected, actual, passed
from (
  select
    id as sort_key,
    id::text as check_id,
    name,
    expected,
    actual,
    passed::text as passed
  from _test_results
  union all
  select
    999999 as sort_key,
    'SUMMARY' as check_id,
    'Total Passed / Failed' as name,
    count(*)::text || ' passed, 0 failed' as expected,
    count(*) filter (where passed)::text || ' passed, ' || count(*) filter (where not passed)::text || ' failed' as actual,
    (count(*) filter (where not passed) = 0)::text as passed
  from _test_results
) t
order by sort_key;

rollback;
