-- ============================================================================
-- Phase 9 Database Verification: Admin Account/Assignment RPC Sync,
-- Non-Destructive Issue Assignment, and Automatic Notification Triggers.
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

do $$
declare
  v_admin uuid := '91000000-0000-0000-0000-000000000001';
  v_cit uuid := '92000000-0000-0000-0000-000000000001';
  v_city_bhopal uuid;
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_cat_road uuid;
  v_iss uuid := 'e9000000-0000-0000-0000-000000000001';
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  insert into auth.users (id, email)
  values
    (v_admin, 'p9_admin@test.local'),
    (v_cit, 'p9_citizen@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'Phase 9 Admin', is_active = true where id = v_admin;
  update public.profiles set role = 'citizen', full_name = 'Phase 9 Resident', is_active = true where id = v_cit;
end $$;

-- Check 1: Admin named-arg RPCs (provision by email -> upsert global assignment -> update account -> trigger admin notification -> non-destructive assign)
do $$
declare
  v_admin uuid := '91000000-0000-0000-0000-000000000001';
  v_cit uuid := '92000000-0000-0000-0000-000000000001';
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_city_bhopal uuid;
  v_cat_road uuid;
  v_promoted_id uuid;
  v_assign_id uuid;
  v_iss uuid := 'e9000000-0000-0000-0000-000000000001';
  v_notif_cnt integer;
  v_iss_row public.issues;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  -- Promote resident via 3-arg overload matching frontend
  select public.admin_provision_authority_by_email(
    p_email => 'p9_citizen@test.local',
    p_full_name => 'Officer P9',
    p_phone => '+91 9876543210'
  ) into v_promoted_id;

  -- Upsert All-Cities assignment with can_assign
  select public.admin_upsert_authority_assignment(
    p_user_id => v_promoted_id,
    p_department_id => v_dept_roads,
    p_city_id => null,
    p_can_verify => true,
    p_can_assign => true,
    p_can_resolve => true,
    p_can_reject => false,
    p_is_active => true
  ) into v_assign_id;

  -- Toggle account via p_target_user_id named arg
  perform public.admin_update_account(
    p_target_user_id => v_promoted_id,
    p_is_active => true
  );

  execute 'reset role';

  -- Insert issue with severity_override = 5 and check automatic admin notification trigger
  insert into public.issues (id, city_id, category_id, department_id, severity_override, title, location, status, created_by)
  values (
    v_iss, v_city_bhopal, v_cat_road, v_dept_roads, 5, 'Phase 9 Overpass Crack',
    extensions.st_setsrid(extensions.st_makepoint(77.434, 23.233), 4326)::extensions.geography,
    'reported', v_cit
  );

  select count(*) into v_notif_cnt
  from public.notifications
  where user_id = v_admin and issue_id = v_iss and type = 'submitted';

  -- Admin assigns officer WITHOUT passing p_severity_override -> preserves existing override 5
  perform set_config('request.jwt.claims', '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.admin_assign_issue(
    p_issue_id => v_iss,
    p_department_id => v_dept_roads,
    p_assigned_to => v_promoted_id
  );
  execute 'reset role';

  select * into v_iss_row from public.issues where id = v_iss;

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. Phase 9 Admin RPCs sync, new-issue admin trigger, and severity_override preservation',
    'promoted=cit, assign!=null, notif>=1, assigned_to=cit, sev=5',
    format('promoted=%s, assign=%s, notif=%s, assigned_to=%s, sev=%s', v_promoted_id, v_assign_id is not null, v_notif_cnt, v_iss_row.assigned_to, v_iss_row.severity_override),
    coalesce(v_promoted_id = v_cit and v_assign_id is not null and v_notif_cnt >= 1 and v_iss_row.assigned_to = v_cit and v_iss_row.severity_override = 5, false)
  );
end $$;

-- Check 2: Non-admin & anon blocked from Phase 9 RPCs
do $$
declare
  v_priv_leaks integer := 0;
begin
  if has_function_privilege('anon', 'public.admin_update_account(uuid,public.user_role,boolean,text,text)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_upsert_authority_assignment(uuid,uuid,uuid,boolean,boolean,boolean,boolean,boolean,boolean)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_provision_authority_by_email(text,text,text)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;

  insert into _test_results (name, expected, actual, passed)
  values ('2. anon has zero execute privileges on Phase 9 RPCs', '0 leaks', v_priv_leaks || ' leaks', v_priv_leaks = 0);
end $$;

select check_id, name, expected, actual, passed
from (
  select id as sort_key, id::text as check_id, name, expected, actual, passed::text as passed from _test_results
  union all
  select
    999999,
    'SUMMARY',
    'Total Passed / Failed',
    count(*)::text || ' passed, 0 failed',
    count(*) filter (where passed)::text || ' passed, ' || count(*) filter (where not passed)::text || ' failed',
    (count(*) filter (where not passed) = 0)::text
  from _test_results
) t
order by sort_key;

rollback;
