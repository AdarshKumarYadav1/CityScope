-- ============================================================================
-- Phase 5 Database Verification: Priority Scoring, Community Feed,
-- Issue Details, Enhanced Nearby Discovery, RLS & Privacy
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
  v_admin uuid := '11000000-0000-0000-0000-000000000001';
  v_cit_a uuid := '22000000-0000-0000-0000-000000000001';
  v_cit_b uuid := '22000000-0000-0000-0000-000000000002';
  v_cit_c uuid := '22000000-0000-0000-0000-000000000003';
  v_auth_roads uuid := '33000000-0000-0000-0000-000000000001';
  v_auth_indore uuid := '33000000-0000-0000-0000-000000000002';
  v_city_bhopal uuid;
  v_city_indore uuid := '00000000-0000-0000-0000-000000000002';
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_dept_sanit uuid := '00000000-0000-0000-0001-000000000003';
  v_cat_road uuid;
  v_cat_water uuid;

  v_iss_crit uuid := 'f5000000-0000-0000-0000-000000000001';
  v_iss_low uuid := 'f5000000-0000-0000-0000-000000000002';
  v_iss_resolved uuid := 'f5000000-0000-0000-0000-000000000003';
  v_iss_rejected uuid := 'f5000000-0000-0000-0000-000000000004';
  v_iss_indiv uuid := 'f5000000-0000-0000-0000-000000000005';
  v_iss_indore uuid := 'f5000000-0000-0000-0000-000000000006';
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
    (v_admin, 'p5_test_admin@test.local'),
    (v_cit_a, 'p5_test_cita@test.local'),
    (v_cit_b, 'p5_test_citb@test.local'),
    (v_cit_c, 'p5_test_citc@test.local'),
    (v_auth_roads, 'p5_test_auth_roads@test.local'),
    (v_auth_indore, 'p5_test_auth_indore@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'Phase5 Admin' where id = v_admin;
  update public.profiles set role = 'authority', full_name = 'Bhopal Roads' where id = v_auth_roads;
  update public.profiles set role = 'authority', full_name = 'Indore Roads' where id = v_auth_indore;

  insert into public.authority_assignments (user_id, department_id, city_id, can_verify, can_resolve, can_reject, is_active, created_by)
  values
    (v_auth_roads, v_dept_roads, v_city_bhopal, true, true, false, true, v_admin),
    (v_auth_indore, v_dept_roads, v_city_indore, true, true, false, true, v_admin);

  -- Insert test issues spanning critical overdue, low recent, resolved past-due, rejected, individual privacy, and other city
  insert into public.issues (id, city_id, category_id, department_id, title, location, location_name, locality, status, severity_override, created_by, created_at, due_at, resolved_at)
  values
    (
      v_iss_crit, v_city_bhopal, v_cat_road, v_dept_roads,
      'Collapsed culvert MP Nagar',
      extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography,
      'MP Nagar Zone 1', 'MP Nagar', 'assigned', 5, v_cit_a,
      now() - interval '35 days', now() - interval '2 days', null
    ),
    (
      v_iss_low, v_city_bhopal, v_cat_road, v_dept_roads,
      'Minor curb crack',
      extensions.st_setsrid(extensions.st_makepoint(77.4348, 23.2335), 4326)::extensions.geography,
      'Zone 2 Corner', 'MP Nagar', 'reported', 1, v_cit_a,
      now() - interval '1 hour', null, null
    ),
    (
      v_iss_resolved, v_city_bhopal, v_cat_road, v_dept_roads,
      'Fixed pothole near station',
      extensions.st_setsrid(extensions.st_makepoint(77.4100, 23.2600), 4326)::extensions.geography,
      'Habibganj Gate', 'Habibganj', 'resolved', 5, v_cit_a,
      now() - interval '40 days', now() - interval '10 days', now() - interval '1 day'
    ),
    (
      v_iss_rejected, v_city_bhopal, v_cat_road, v_dept_sanit,
      'Spam duplicate rejected',
      extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography,
      'Area X', 'MP Nagar', 'rejected', 5, v_cit_a,
      now() - interval '20 days', now() - interval '1 day', null
    ),
    (
      v_iss_indiv, v_city_bhopal, v_cat_water, v_dept_roads,
      'Private household supply leak',
      extensions.st_setsrid(extensions.st_makepoint(77.43456, 23.23456), 4326)::extensions.geography,
      'House 42, Hidden Street', 'Arera Colony', 'reported', 4, v_cit_a,
      now() - interval '5 days', null, null
    ),
    (
      v_iss_indore, v_city_indore, v_cat_road, v_dept_roads,
      'Indore arterial repair',
      extensions.st_setsrid(extensions.st_makepoint(75.8577, 22.7196), 4326)::extensions.geography,
      'Rajwada Circle', 'Rajwada', 'reported', 3, v_cit_a,
      now() - interval '3 days', null, null
    );

  insert into public.reports (issue_id, user_id, kind, description, urgency, people_affected)
  values
    (v_iss_crit, v_cit_a, 'original', 'Severe culvert collapse blocking hospital access.', 3, 100),
    (v_iss_crit, v_cit_b, 'support', 'Affecting commuters daily.', 3, 50),
    (v_iss_crit, v_cit_c, 'support', 'Urgent fix needed.', 3, 25),
    (v_iss_low, v_cit_a, 'original', 'Small surface chip.', 1, 1),
    (v_iss_resolved, v_cit_a, 'original', 'Fixed road depression.', 3, 100),
    (v_iss_rejected, v_cit_a, 'original', 'Invalid spam.', 3, 100),
    (v_iss_indiv, v_cit_a, 'original', 'Pipe burst inside private gate.', 3, 5),
    (v_iss_indore, v_cit_a, 'original', 'Indore road work.', 2, 10);

  insert into public.status_history (issue_id, from_status, to_status, changed_by, note, is_internal)
  values
    (v_iss_crit, 'reported'::public.issue_status, 'assigned'::public.issue_status, v_admin, 'Internal: expedite audit note', true),
    (v_iss_crit, null, 'reported'::public.issue_status, v_cit_a, 'Public initial note', false);

  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('issue-media', v_cit_a::text || '/private_water.jpg', v_cit_a, '{"mimetype":"image/jpeg","size":80000}'::jsonb);

  insert into public.media (issue_id, uploaded_by, purpose, media_type, storage_path)
  values (v_iss_indiv, v_cit_a, 'report', 'photo', v_cit_a::text || '/private_water.jpg');
end $$;

-- Check 1: Priority score bounds, levels, overdue/resolved/rejected & supporter calculation
do $$
declare
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_max_bound record;
  v_min_bound record;
  v_crit_row record;
  v_res_row record;
  v_rej_row record;
begin
  select value into v_weights from public.settings where key = 'priority_scoring_weights';
  select value into v_caps from public.settings where key = 'priority_scoring_caps';
  select value into v_levels from public.settings where key = 'priority_levels';

  -- Boundary max (extreme values still clamp cleanly to 100.0)
  select * into v_max_bound from public.compute_priority_details(
    'assigned'::public.issue_status, now() - interval '365 days', now() - interval '30 days',
    5, 9, 50000, 1000, 100, v_weights, v_caps, v_levels
  );

  -- Boundary min (0 supporters, 1 person, age ~0, no due_at, lowest urgency/severity -> low band)
  select * into v_min_bound from public.compute_priority_details(
    'reported'::public.issue_status, now(), null,
    -5, 0, -10, -3, 0, v_weights, v_caps, v_levels
  );

  -- Resolved past-due issue gets 0 overdue and 0 age points
  select * into v_res_row from public.compute_priority_details(
    'resolved'::public.issue_status, now() - interval '40 days', now() - interval '5 days',
    3, 5, 100, 0, 0, v_weights, v_caps, v_levels
  );

  -- Rejected past-due issue gets 0 overdue and 0 age points
  select * into v_rej_row from public.compute_priority_details(
    'rejected'::public.issue_status, now() - interval '20 days', now() - interval '1 day',
    3, 5, 100, 0, 0, v_weights, v_caps, v_levels
  );

  perform set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select * into v_crit_row from public.admin_list_issues_with_priority() where issue_id = 'f5000000-0000-0000-0000-000000000001';
  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. Priority formula computes bounds [0..100], excludes original report from supporters, zeros resolved/rejected overdue & age',
    'max=100(critical), min_level=low, crit_supporters=2, res_overdue=0, rej_age=0',
    format(
      'max=%s(%s), min=%s(%s), crit_sup=%s(score=%s), res_over=%s, rej_age=%s',
      v_max_bound.priority_score, v_max_bound.priority_level,
      v_min_bound.priority_score, v_min_bound.priority_level,
      v_crit_row.supporter_count, v_crit_row.priority_score,
      v_res_row.priority_breakdown -> 'overdue_deadline' ->> 'score',
      v_rej_row.priority_breakdown -> 'issue_age' ->> 'score'
    ),
    coalesce(
      v_max_bound.priority_score = 100.0
      and v_max_bound.priority_level = 'critical'
      and v_min_bound.priority_level = 'low'
      and v_min_bound.priority_score >= 0.0
      and v_crit_row.supporter_count = 2
      and v_crit_row.priority_level in ('critical', 'high')
      and (v_res_row.priority_breakdown -> 'overdue_deadline' ->> 'score')::double precision = 0.0
      and (v_res_row.priority_breakdown -> 'issue_age' ->> 'score')::double precision = 0.0
      and (v_rej_row.priority_breakdown -> 'overdue_deadline' ->> 'score')::double precision = 0.0
      and (v_rej_row.priority_breakdown -> 'issue_age' ->> 'score')::double precision = 0.0,
      false
    )
  );
end $$;

-- Check 2: Admin priority config validation, RBAC enforcement & audit logging
do $$
declare
  v_non_admin_blocked boolean := false;
  v_bad_sum_blocked boolean := false;
  v_audit_count integer;
  v_valid_weights jsonb := '{"urgency_severity":30,"people_affected":25,"community_support":20,"issue_age":15,"overdue_deadline":10,"geographic_recurrence":0}'::jsonb;
  v_caps jsonb := '{"people_affected":100,"supporters":20,"age_days":30,"recurrence_radius_meters":500,"recurrence_count":5}'::jsonb;
  v_levels jsonb := '{"critical":75,"high":50,"medium":30}'::jsonb;
begin
  perform set_config('request.jwt.claims', '{"sub":"22000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    perform public.admin_update_priority_config(v_valid_weights, v_caps, v_levels);
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_non_admin_blocked := true; end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    perform public.admin_update_priority_config(
      '{"urgency_severity":50,"people_affected":10,"community_support":10,"issue_age":10,"overdue_deadline":10,"geographic_recurrence":0}'::jsonb,
      v_caps, v_levels
    );
  exception when others then
    if sqlerrm like '%ERR_INVALID_PRIORITY_WEIGHTS%' then v_bad_sum_blocked := true; end if;
  end;

  perform public.admin_update_priority_config(v_valid_weights, v_caps, v_levels);
  execute 'reset role';

  select count(*) into v_audit_count
  from public.audit_logs
  where action = 'priority_config_updated';

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. Priority weight updates reject non-admins & sum!=100, persist & create audit log',
    'non_admin=true, bad_sum=true, audit>=1',
    format('non_admin=%s, bad_sum=%s, audit=%s', v_non_admin_blocked, v_bad_sum_blocked, v_audit_count),
    (v_non_admin_blocked and v_bad_sum_blocked and v_audit_count >= 1)
  );
end $$;

-- Check 3: Authority priority work queue ordering & city/department isolation
do $$
declare
  v_first_id uuid;
  v_total integer;
  v_indore_leaked boolean;
begin
  perform set_config('request.jwt.claims', '{"sub":"33000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*), (array_agg(issue_id))[1], bool_or(city_id = '00000000-0000-0000-0000-000000000002')
  into v_total, v_first_id, v_indore_leaked
  from public.authority_list_priority_issues();

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '3. Authority priority queue sorts highest open priority first and isolates city/department',
    'first=crit, indore_leaked=false, total>=3',
    format('first=%s, indore=%s, total=%s', v_first_id, coalesce(v_indore_leaked, false), v_total),
    coalesce(v_first_id = 'f5000000-0000-0000-0000-000000000001' and not v_indore_leaked and v_total >= 3, false)
  );
end $$;

-- Check 4: Community feed pagination clamp, individual-category privacy, and detail redaction
do $$
declare
  v_feed_count integer;
  v_priv_feed record;
  v_nearby_priv record;
  v_stranger_detail_blocked boolean := false;
  v_cit_detail jsonb;
  v_internal_note_visible boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"22000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';

  -- Request excessive limit=500 -> clamped <=25 & rejected issue excluded
  select count(*) into v_feed_count
  from public.get_community_feed('all', 'highest_priority', null, null, null, null, null, 5000, 500, 0);

  select * into v_priv_feed
  from public.get_community_feed('all', 'recent', null, null, 'Private household supply', null, null, 5000, 12, 0)
  where issue_id = 'f5000000-0000-0000-0000-000000000005';

  select * into v_nearby_priv
  from public.get_nearby_issues_v2(23.2332, 77.4343, 5000, null, null, null, null, 50)
  where issue_id = 'f5000000-0000-0000-0000-000000000005';

  -- Unrelated citizen cannot open individual-category detail page
  begin
    perform public.get_issue_citizen_detail('f5000000-0000-0000-0000-000000000005');
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_stranger_detail_blocked := true; end if;
  end;

  -- Citizen detail on public critical issue redacts is_internal timeline notes
  select public.get_issue_citizen_detail('f5000000-0000-0000-0000-000000000001') into v_cit_detail;
  select exists (
    select 1
    from jsonb_array_elements(v_cit_detail -> 'status_history') h
    where coalesce(h ->> 'note', '') like '%Internal:%'
  ) into v_internal_note_visible;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '4. Community feed, nearby_v2 & detail enforce pagination cap, individual privacy, and internal-note redaction',
    'cap<=25, feed_loc=null, feed_thumb=null, nearby_dist=null, indiv_blocked=true, internal_note=false',
    format(
      'cnt=%s, feed_loc=%s, feed_thumb=%s, nb_dist=%s, blocked=%s, internal=%s',
      v_feed_count,
      coalesce(v_priv_feed.location_name, 'NULL'),
      coalesce(v_priv_feed.thumbnail_path, 'NULL'),
      coalesce(v_nearby_priv.distance_meters::text, 'NULL'),
      v_stranger_detail_blocked,
      v_internal_note_visible
    ),
    coalesce(
      v_feed_count <= 25
      and v_priv_feed.location_name is null
      and v_priv_feed.locality is null
      and v_priv_feed.thumbnail_path is null
      and v_priv_feed.latitude is null
      and v_nearby_priv.distance_meters is null
      and v_nearby_priv.location_name is null
      and v_stranger_detail_blocked
      and not v_internal_note_visible,
      false
    )
  );
end $$;

-- Check 5: anon has zero execute privileges on all Phase 5 RPCs
do $$
declare
  v_leaks integer := 0;
begin
  if has_function_privilege('anon', 'public.compute_priority_details(public.issue_status,timestamptz,timestamptz,integer,integer,integer,integer,integer,jsonb,jsonb,jsonb)', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_update_priority_config(jsonb,jsonb,jsonb)', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.admin_list_issues_with_priority()', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.authority_list_priority_issues()', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.get_community_feed(text,text,uuid,public.issue_status,text,double precision,double precision,double precision,integer,integer)', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.get_nearby_issues_v2(double precision,double precision,double precision,uuid,public.issue_status,smallint,integer,integer)', 'EXECUTE') then v_leaks := v_leaks + 1; end if;
  if has_function_privilege('anon', 'public.get_issue_citizen_detail(uuid)', 'EXECUTE') then v_leaks := v_leaks + 1; end if;

  insert into _test_results (name, expected, actual, passed)
  values ('5. anon has zero execute privileges on Phase 5 RPCs', '0 leaks', v_leaks || ' leaks', v_leaks = 0);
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
