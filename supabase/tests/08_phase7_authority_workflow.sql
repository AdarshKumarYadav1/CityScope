-- ============================================================================
-- Phase 7 Database Verification: Frontend-Synchronized Authority Workflow RPCs
-- Verifies transition_issue_status(uuid, text, ...), All-Cities (NULL city_id),
-- intermediate progress notes, target due dates, and strict RBAC isolation.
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
  v_admin uuid := '71000000-0000-0000-0000-000000000001';
  v_cit uuid := '72000000-0000-0000-0000-000000000001';
  v_auth_global uuid := '73000000-0000-0000-0000-000000000001';
  v_auth_other uuid := '73000000-0000-0000-0000-000000000002';
  v_city_bhopal uuid;
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_dept_water uuid := '00000000-0000-0000-0001-000000000004';
  v_cat_road uuid;
  v_iss uuid := 'e7000000-0000-0000-0000-000000000001';
  v_iss_other uuid := 'e7000000-0000-0000-0000-000000000002';
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  insert into auth.users (id, email)
  values
    (v_admin, 'p7_admin@test.local'),
    (v_cit, 'p7_cit@test.local'),
    (v_auth_global, 'p7_global_roads@test.local'),
    (v_auth_other, 'p7_water@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'Phase 7 Admin', is_active = true where id = v_admin;
  update public.profiles set role = 'citizen', full_name = 'Phase 7 Citizen', is_active = true where id = v_cit;
  update public.profiles set role = 'authority', full_name = 'Global Roads Officer', is_active = true where id = v_auth_global;
  update public.profiles set role = 'authority', full_name = 'Water Officer', is_active = true where id = v_auth_other;

  -- All-Cities (city_id = NULL) authority assignment with can_assign = true
  insert into public.authority_assignments (
    user_id, department_id, city_id, can_verify, can_assign, can_resolve, can_reject, is_active, created_by
  )
  values
    (v_auth_global, v_dept_roads, null, true, true, true, false, true, v_admin),
    (v_auth_other, v_dept_water, v_city_bhopal, true, true, true, false, true, v_admin);

  insert into public.issues (id, city_id, category_id, department_id, title, location, locality, status, created_by)
  values
    (
      v_iss, v_city_bhopal, v_cat_road, v_dept_roads, 'Phase 7 Sinkhole',
      extensions.st_setsrid(extensions.st_makepoint(77.434, 23.233), 4326)::extensions.geography,
      'MP Nagar', 'reported', v_cit
    ),
    (
      v_iss_other, v_city_bhopal, v_cat_road, v_dept_water, 'Phase 7 Water Main',
      extensions.st_setsrid(extensions.st_makepoint(77.435, 23.234), 4326)::extensions.geography,
      'Arera Colony', 'reported', v_cit
    );

  insert into public.reports (issue_id, user_id, kind, description, urgency, people_affected)
  values
    (v_iss, v_cit, 'original', 'Collapsed drain edge.', 3, 25),
    (v_iss_other, v_cit, 'original', 'Burst water pipe.', 3, 15);

  insert into storage.objects (bucket_id, name, owner, metadata)
  values (
    'issue-media',
    v_auth_global::text || '/res-phase7.jpg',
    v_auth_global,
    '{"mimetype":"image/jpeg","size":102400}'::jsonb
  );
end $$;

-- Check 1: All-Cities (NULL city_id) authority sees department issue & runs full frontend-contract transition flow
do $$
declare
  v_iss uuid := 'e7000000-0000-0000-0000-000000000001';
  v_iss_other uuid := 'e7000000-0000-0000-0000-000000000002';
  v_listed_cnt integer;
  v_cross_dept_blocked boolean := false;
  v_empty_progress_blocked boolean := false;
  v_due timestamptz := '2026-12-15T00:00:00Z';
  v_row public.issues;
  v_hist_cnt integer;
  v_notif_cnt integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"73000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_listed_cnt from public.authority_list_priority_issues() where issue_id = v_iss;

  begin
    perform * from public.transition_issue_status(p_issue_id => v_iss_other, p_action => 'verify');
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_cross_dept_blocked := true; end if;
  end;

  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'verify', p_note => 'Field verified');
  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'assign', p_note => 'Accepted by crew', p_due_at => v_due);
  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'start_progress', p_note => 'Excavation started');

  begin
    perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'progress_note', p_note => '   ');
  exception when others then
    if sqlerrm like '%ERR_NOTE_REQUIRED%' then v_empty_progress_blocked := true; end if;
  end;

  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'progress_note', p_note => 'Concrete curing in progress');
  perform * from public.transition_issue_status(
    p_issue_id => v_iss,
    p_action => 'resolve',
    p_note => 'Road restored cleanly',
    p_resolution_storage_path => '73000000-0000-0000-0000-000000000001/res-phase7.jpg'
  );

  execute 'reset role';

  select * into v_row from public.issues where id = v_iss;
  select count(*) into v_hist_cnt from public.status_history where issue_id = v_iss;
  select count(*) into v_notif_cnt from public.notifications where issue_id = v_iss and user_id = '72000000-0000-0000-0000-000000000001';

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. Phase 7 All-Cities authority completes verify->assign->in_progress->progress_note->resolve flow',
    'listed=1, cross_dept=true, empty_note=true, status=resolved, assigned=auth, due=2026-12-15, hist=5, notif=5',
    format(
      'listed=%s, cross_dept=%s, empty_note=%s, status=%s, assigned=%s, due=%s, hist=%s, notif=%s',
      v_listed_cnt, v_cross_dept_blocked, v_empty_progress_blocked, v_row.status, v_row.assigned_to, v_row.due_at, v_hist_cnt, v_notif_cnt
    ),
    coalesce(
      v_listed_cnt = 1
      and v_cross_dept_blocked
      and v_empty_progress_blocked
      and v_row.status = 'resolved'::public.issue_status
      and v_row.assigned_to = '73000000-0000-0000-0000-000000000001'::uuid
      and v_row.due_at = v_due
      and v_hist_cnt = 5
      and v_notif_cnt = 5,
      false
    )
  );
end $$;

-- Check 2: Citizen cannot call new overload & anon has zero execute privileges
do $$
declare
  v_cit_blocked boolean := false;
  v_anon_leak boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"72000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    perform * from public.transition_issue_status(p_issue_id => 'e7000000-0000-0000-0000-000000000002'::uuid, p_action => 'verify');
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_cit_blocked := true; end if;
  end;
  execute 'reset role';

  if has_function_privilege('anon', 'public.transition_issue_status(uuid,text,text,uuid,uuid,timestamptz,text)', 'EXECUTE') then
    v_anon_leak := true;
  end if;

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. Citizen & anon blocked from Phase 7 transition_issue_status overload',
    'cit_blocked=true, anon_leak=false',
    format('cit_blocked=%s, anon_leak=%s', v_cit_blocked, v_anon_leak),
    (v_cit_blocked and not v_anon_leak)
  );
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
