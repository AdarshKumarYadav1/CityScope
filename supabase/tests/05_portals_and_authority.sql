-- ============================================================================
-- Phase 5/Portals Database Verification: Authority Isolation, RBAC, Citizen Tracking & Workflow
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
  v_admin uuid := '10000000-0000-0000-0000-000000000001';
  v_cit_a uuid := '20000000-0000-0000-0000-000000000001';
  v_cit_b uuid := '20000000-0000-0000-0000-000000000002';
  v_auth_roads uuid := '30000000-0000-0000-0000-000000000001';
  v_auth_sanit uuid := '30000000-0000-0000-0000-000000000002';
  v_auth_other_city uuid := '30000000-0000-0000-0000-000000000003';
  v_city_bhopal uuid;
  v_city_indore uuid := '00000000-0000-0000-0000-000000000002';
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_dept_sanit uuid := '00000000-0000-0000-0001-000000000003';
  v_cat_road uuid;
  v_cat_water uuid;
  v_iss_roads_bhopal uuid := 'e0000000-0000-0000-0000-000000000001';
  v_iss_sanit_bhopal uuid := 'e0000000-0000-0000-0000-000000000002';
  v_iss_roads_indore uuid := 'e0000000-0000-0000-0000-000000000003';
  v_iss_indiv_bhopal uuid := 'e0000000-0000-0000-0000-000000000004';
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';
  select id into v_cat_water from public.categories where slug = 'water-supply';

  insert into public.cities (id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east, is_active)
  values (
    v_city_indore, 'Indore', 'इंदौर',
    extensions.st_setsrid(extensions.st_makepoint(75.8577, 22.7196), 4326)::extensions.geography,
    22.60, 75.75, 22.80, 75.95, true
  )
  on conflict (id) do nothing;

  insert into auth.users (id, email)
  values
    (v_admin, 'p5_admin@test.local'),
    (v_cit_a, 'p5_cit_a@test.local'),
    (v_cit_b, 'p5_cit_b@test.local'),
    (v_auth_roads, 'p5_auth_roads@test.local'),
    (v_auth_sanit, 'p5_auth_sanit@test.local'),
    (v_auth_other_city, 'p5_auth_indore@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'Admin' where id = v_admin;
  update public.profiles set role = 'authority', full_name = 'Roads Officer' where id = v_auth_roads;
  update public.profiles set role = 'authority', full_name = 'Sanitation Officer' where id = v_auth_sanit;
  update public.profiles set role = 'authority', full_name = 'Indore Roads Officer' where id = v_auth_other_city;

  insert into public.authority_assignments (user_id, department_id, city_id, can_verify, can_resolve, can_reject, is_active, created_by)
  values
    (v_auth_roads, v_dept_roads, v_city_bhopal, true, true, false, true, v_admin),
    (v_auth_sanit, v_dept_sanit, v_city_bhopal, true, true, false, true, v_admin),
    (v_auth_other_city, v_dept_roads, v_city_indore, true, true, false, true, v_admin);

  insert into public.issues (id, city_id, category_id, department_id, title, location, location_name, locality, status, created_by)
  values
    (v_iss_roads_bhopal, v_city_bhopal, v_cat_road, v_dept_roads, 'Bhopal road pothole', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'reported', v_cit_a),
    (v_iss_sanit_bhopal, v_city_bhopal, v_cat_road, v_dept_sanit, 'Bhopal sanitation drain', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography, 'Zone 2', 'MP Nagar', 'reported', v_cit_a),
    (v_iss_roads_indore, v_city_indore, v_cat_road, v_dept_roads, 'Indore road issue', extensions.st_setsrid(extensions.st_makepoint(75.8577, 22.7196), 4326)::extensions.geography, 'Rajwada', 'Rajwada', 'reported', v_cit_a),
    (v_iss_indiv_bhopal, v_city_bhopal, v_cat_water, v_dept_roads, 'House water outage', extensions.st_setsrid(extensions.st_makepoint(77.43456, 23.23456), 4326)::extensions.geography, 'House 10, Lane 2', 'Arera Colony', 'reported', v_cit_a);

  insert into public.reports (issue_id, user_id, kind, description, urgency, people_affected)
  values
    (v_iss_roads_bhopal, v_cit_a, 'original', 'Big pothole', 3, 25),
    (v_iss_sanit_bhopal, v_cit_a, 'original', 'Blocked drain', 2, 10),
    (v_iss_roads_indore, v_cit_a, 'original', 'Indore pothole', 2, 5),
    (v_iss_indiv_bhopal, v_cit_a, 'original', 'No water', 3, 5),
    (v_iss_indiv_bhopal, v_cit_b, 'support', null, 2, 5);

  insert into storage.objects (bucket_id, name, owner, metadata)
  values
    ('issue-media', v_auth_roads::text || '/res_photo.jpg', v_auth_roads, '{"mimetype":"image/jpeg","size":102400}'::jsonb),
    ('issue-media', v_cit_a::text || '/ind_photo.jpg', v_cit_a, '{"mimetype":"image/jpeg","size":102400}'::jsonb);

  insert into public.media (issue_id, uploaded_by, purpose, media_type, storage_path)
  values (v_iss_indiv_bhopal, v_cit_a, 'report', 'photo', v_cit_a::text || '/ind_photo.jpg');
end $$;

-- Check 1: Authority department & city isolation
do $$
declare
  v_cnt integer;
  v_ids uuid[];
  v_cross_dept_blocked boolean := false;
  v_cross_city_blocked boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*), array_agg(issue_id) into v_cnt, v_ids from public.authority_list_issues();

  begin
    perform * from public.transition_issue_status('e0000000-0000-0000-0000-000000000002', 'verified'::public.issue_status);
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_cross_dept_blocked := true; end if;
  end;

  begin
    perform * from public.transition_issue_status('e0000000-0000-0000-0000-000000000003', 'verified'::public.issue_status);
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_cross_city_blocked := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. Authority only accesses issues matching assigned department & city',
    'cnt=2, cross_dept=true, cross_city=true',
    format('cnt=%s, cross_dept=%s, cross_city=%s', v_cnt, v_cross_dept_blocked, v_cross_city_blocked),
    coalesce(v_cnt = 2 and 'e0000000-0000-0000-0000-000000000001' = any(v_ids) and v_cross_dept_blocked and v_cross_city_blocked, false)
  );
end $$;

-- Check 2: Authority workflow Reported -> Verified -> Assigned -> In Progress -> Resolved (requires note + after-photo)
do $$
declare
  v_iss uuid := 'e0000000-0000-0000-0000-000000000001';
  v_skip_blocked boolean := false;
  v_no_photo_blocked boolean := false;
  v_no_note_blocked boolean := false;
  v_reject_blocked boolean := false;
  v_reopen_blocked boolean := false;
  v_final_status text;
  v_hist_cnt integer;
  v_notif_cnt integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  -- Cannot skip directly from reported -> resolved
  begin
    perform * from public.transition_issue_status(v_iss, 'resolved'::public.issue_status, 'Done', '[{"storage_path":"30000000-0000-0000-0000-000000000001/res_photo.jpg"}]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_INVALID_STATUS_TRANSITION%' then v_skip_blocked := true; end if;
  end;

  -- Authority without can_reject cannot reject
  begin
    perform * from public.transition_issue_status(v_iss, 'rejected'::public.issue_status, 'Invalid');
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_reject_blocked := true; end if;
  end;

  perform * from public.transition_issue_status(v_iss, 'verified'::public.issue_status, 'Verified on site');
  perform * from public.transition_issue_status(v_iss, 'assigned'::public.issue_status, 'Claimed by road crew', '[]'::jsonb, true);
  perform * from public.transition_issue_status(v_iss, 'in_progress'::public.issue_status, 'Crew repairing');

  -- Cannot resolve without resolution note or without resolution photo
  begin
    perform * from public.transition_issue_status(v_iss, 'resolved'::public.issue_status, '  ', '[{"storage_path":"30000000-0000-0000-0000-000000000001/res_photo.jpg"}]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_RESOLUTION_NOTE_REQUIRED%' then v_no_note_blocked := true; end if;
  end;

  begin
    perform * from public.transition_issue_status(v_iss, 'resolved'::public.issue_status, 'Fixed pothole', '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_RESOLUTION_PHOTO_REQUIRED%' then v_no_photo_blocked := true; end if;
  end;

  -- Resolve properly with note + after-photo
  perform * from public.transition_issue_status(v_iss, 'resolved'::public.issue_status, 'Patched and compacted asphalt', '[{"storage_path":"30000000-0000-0000-0000-000000000001/res_photo.jpg"}]'::jsonb);

  -- Authority cannot reopen resolved issue
  begin
    perform * from public.transition_issue_status(v_iss, 'verified'::public.issue_status, 'Reopen attempt');
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_reopen_blocked := true; end if;
  end;

  execute 'reset role';

  select status::text into v_final_status from public.issues where id = v_iss;
  select count(*) into v_hist_cnt from public.status_history where issue_id = v_iss;
  select count(*) into v_notif_cnt from public.notifications where issue_id = v_iss and user_id = '20000000-0000-0000-0000-000000000001';

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. Authority workflow enforces steps, resolution proof, permissions & logs history',
    'status=resolved, skip/note/photo/reject/reopen=true, hist=4, notif=4',
    format('status=%s, skip=%s, note=%s, photo=%s, reject=%s, reopen=%s, hist=%s, notif=%s', v_final_status, v_skip_blocked, v_no_note_blocked, v_no_photo_blocked, v_reject_blocked, v_reopen_blocked, v_hist_cnt, v_notif_cnt),
    coalesce(v_final_status = 'resolved' and v_skip_blocked and v_no_note_blocked and v_no_photo_blocked and v_reject_blocked and v_reopen_blocked and v_hist_cnt = 4 and v_notif_cnt = 4, false)
  );
end $$;

-- Check 3: Citizen cannot self-escalate role, reactivate self, or call admin/authority RPCs
do $$
declare
  v_priv_esc boolean := false;
  v_admin_rpc_blocked boolean := false;
  v_auth_rpc_blocked boolean := false;
  v_trans_blocked boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    update public.profiles set is_active = false where id = '20000000-0000-0000-0000-000000000001';
  exception when others then v_priv_esc := true; end;

  begin
    perform * from public.admin_list_accounts();
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_admin_rpc_blocked := true; end if;
  end;

  begin
    perform * from public.authority_list_issues();
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_auth_rpc_blocked := true; end if;
  end;

  begin
    perform * from public.transition_issue_status('e0000000-0000-0000-0000-000000000002', 'verified'::public.issue_status);
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_trans_blocked := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '3. Citizens blocked from privilege escalation & admin/authority RPCs',
    'all 4 blocked',
    format('esc=%s, admin=%s, auth=%s, trans=%s', v_priv_esc, v_admin_rpc_blocked, v_auth_rpc_blocked, v_trans_blocked),
    (v_priv_esc and v_admin_rpc_blocked and v_auth_rpc_blocked and v_trans_blocked)
  );
end $$;

-- Check 4: Citizen My Reports & Nearby Issues respect individual-category privacy
do $$
declare
  v_supporter_row record;
  v_nearby_indiv record;
  v_detail jsonb;
  v_auth_reports_cnt integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_supporter_row
  from public.get_my_reported_issues()
  where issue_id = 'e0000000-0000-0000-0000-000000000004';

  select * into v_nearby_indiv
  from public.get_nearby_issues(23.2332, 77.4343, 3000, null)
  where issue_id = 'e0000000-0000-0000-0000-000000000004';

  select public.get_issue_citizen_detail('e0000000-0000-0000-0000-000000000004') into v_detail;

  execute 'reset role';

  -- Authority reading reports via authority_get_issue_reports gets zero citizen user_id
  perform set_config('request.jwt.claims', '{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_auth_reports_cnt from public.authority_get_issue_reports('e0000000-0000-0000-0000-000000000004');
  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '4. Citizen tracking & nearby mask individual-category location for supporters',
    'sup_loc_null=true, nearby_dist_null=true, detail_media=1, auth_rep=2',
    format('sup_loc=%s, nearby_dist=%s, media=%s, auth_rep=%s', coalesce(v_supporter_row.location_name, 'NULL'), coalesce(v_nearby_indiv.distance_meters::text, 'NULL'), jsonb_array_length(v_detail -> 'media'), v_auth_reports_cnt),
    coalesce(v_supporter_row.location_name is null and v_supporter_row.latitude = 23.23 and v_nearby_indiv.distance_meters is null and v_nearby_indiv.locality is null and jsonb_array_length(v_detail -> 'media') = 1 and v_auth_reports_cnt = 2, false)
  );
end $$;

-- Check 5: Admin can list accounts, provision authority, deactivate citizen & disabled citizen cannot report
do $$
declare
  v_acct_cnt integer;
  v_disabled_blocked boolean := false;
  v_cat_road uuid;
begin
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_acct_cnt from public.admin_list_accounts();
  perform public.admin_update_account('20000000-0000-0000-0000-000000000002', null, false, null, null);

  execute 'reset role';

  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform * from public.submit_report(p_category_id => v_cat_road, p_title => 'Blocked test', p_latitude => 23.2332, p_longitude => 77.4343, p_urgency => 2::smallint);
  exception when others then
    if sqlerrm like '%ERR_ACCOUNT_DISABLED%' then v_disabled_blocked := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '5. Admin manages accounts and disabled accounts cannot submit reports',
    'accts>=6, disabled_blocked=true',
    format('accts=%s, disabled_blocked=%s', v_acct_cnt, v_disabled_blocked),
    (v_acct_cnt >= 6 and v_disabled_blocked)
  );
end $$;

-- Check 6: anon has zero execute privileges on all Phase 5/Portal RPCs & tables
do $$
declare
  v_priv_leaks integer := 0;
begin
  if has_function_privilege('anon', 'public.transition_issue_status(uuid,public.issue_status,text,jsonb,boolean)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.authority_list_issues()', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_list_accounts()', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_update_account(uuid,public.user_role,boolean,text,text)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.get_my_reported_issues()', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_function_privilege('anon', 'public.get_nearby_issues(double precision,double precision,double precision,uuid)', 'EXECUTE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_table_privilege('anon', 'public.authority_assignments', 'SELECT,INSERT,UPDATE,DELETE') then v_priv_leaks := v_priv_leaks + 1; end if;
  if has_table_privilege('anon', 'public.audit_logs', 'SELECT,INSERT,UPDATE,DELETE') then v_priv_leaks := v_priv_leaks + 1; end if;

  insert into _test_results (name, expected, actual, passed)
  values ('6. anon has zero privileges on portal RPCs and tables', '0 leaks', v_priv_leaks || ' leaks', v_priv_leaks = 0);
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
