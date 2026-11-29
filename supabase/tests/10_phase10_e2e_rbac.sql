-- ============================================================================
-- Phase 10 Database E2E & RBAC Matrix Verification:
-- Tests Workflows 1–6 inside a single rolled-back PostgreSQL transaction:
--  W1: Citizen submits complaint + media + location -> Admin notified
--  W2: Duplicate citizen detects & supports -> report_count updates
--  W3: Admin assigns issue -> Authority accepts -> progresses -> resolves w/ proof
--  W4: Admin monitors updated status, media & priority stats
--  W5: Admin inspects category-wise heatmap & hotspot cluster metrics
--  W6: Citizens, Authorities & Admins blocked from each other's restricted ops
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
  v_admin uuid := 'a1000000-0000-0000-0000-000000000001';
  v_cit_1 uuid := 'c1000000-0000-0000-0000-000000000001';
  v_cit_2 uuid := 'c1000000-0000-0000-0000-000000000002';
  v_auth_roads uuid := 'd1000000-0000-0000-0000-000000000001';
  v_city_bhopal uuid;
  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_cat_road uuid;
  v_iss_id uuid;
  v_dup_cnt integer;
  v_rep_after integer;
  v_admin_notif integer;
  v_cit_notif integer;
  v_heat_cnt integer;
  v_cit_blocked boolean := false;
  v_auth_blocked boolean := false;
  v_final_status text;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  insert into auth.users (id, email)
  values
    (v_admin, 'p10_admin@test.local'),
    (v_cit_1, 'p10_cit1@test.local'),
    (v_cit_2, 'p10_cit2@test.local'),
    (v_auth_roads, 'p10_auth@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'P10 Admin', is_active = true where id = v_admin;
  update public.profiles set role = 'citizen', full_name = 'P10 Citizen 1', is_active = true where id = v_cit_1;
  update public.profiles set role = 'citizen', full_name = 'P10 Citizen 2', is_active = true where id = v_cit_2;
  update public.profiles set role = 'authority', full_name = 'P10 Roads Auth', is_active = true where id = v_auth_roads;

  insert into storage.objects (bucket_id, name, owner, metadata)
  values
    ('issue-media', v_cit_1::text || '/p10_report.jpg', v_cit_1, '{"mimetype":"image/jpeg","size":92000}'::jsonb),
    ('issue-media', v_auth_roads::text || '/p10_res.jpg', v_auth_roads, '{"mimetype":"image/jpeg","size":96000}'::jsonb);

  -- Admin provisions authority officer in Roads dept
  perform set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.admin_upsert_authority_assignment(
    p_user_id => v_auth_roads,
    p_department_id => v_dept_roads,
    p_city_id => v_city_bhopal,
    p_can_verify => true,
    p_can_assign => true,
    p_can_resolve => true,
    p_can_reject => false,
    p_is_active => true
  );
  execute 'reset role';

  -- W1: Citizen 1 submits issue + media -> Admin notified automatically
  perform set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select issue_id into v_iss_id from public.submit_report(
    p_category_id => v_cat_road,
    p_title => 'Phase 10 Signal Pothole',
    p_description => 'Deep hazard blocking junction',
    p_latitude => 23.2335,
    p_longitude => 77.4345,
    p_urgency => 3::smallint,
    p_people_affected => 50,
    p_media => jsonb_build_array(jsonb_build_object('media_type', 'photo', 'storage_path', v_cit_1::text || '/p10_report.jpg'))
  );
  execute 'reset role';

  select count(*) into v_admin_notif from public.notifications where user_id = v_admin and issue_id = v_iss_id and type = 'submitted';

  -- W2: Citizen 2 detects duplicate & supports ("I Face This Too")
  perform set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_dup_cnt from public.find_similar_issues(v_cat_road, 23.2336, 77.4346, 'Signal Pothole');
  select report_count into v_rep_after from public.submit_report(
    p_issue_id => v_iss_id,
    p_urgency => 3::smallint,
    p_people_affected => 25
  );
  -- W6 RBAC: Citizen blocked from authority/admin actions
  begin
    perform * from public.admin_list_accounts();
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_cit_blocked := true; end if;
  end;
  execute 'reset role';

  -- W3: Admin assigns issue -> Authority accepts -> progresses -> resolves w/ proof
  perform set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.admin_assign_issue(p_issue_id => v_iss_id, p_department_id => v_dept_roads, p_assigned_to => v_auth_roads, p_advance_to_assigned => true, p_note => 'Routed to Roads');
  execute 'reset role';

  perform set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  -- W6 RBAC: Authority blocked from admin priority/account config
  begin
    perform * from public.admin_list_accounts();
  exception when others then
    if sqlerrm like '%ERR_FORBIDDEN%' then v_auth_blocked := true; end if;
  end;
  perform * from public.transition_issue_status(p_issue_id => v_iss_id, p_action => 'start_progress', p_note => 'Crew dispatched');
  perform * from public.transition_issue_status(p_issue_id => v_iss_id, p_action => 'progress_note', p_note => 'Asphalt poured');
  perform * from public.transition_issue_status(
    p_issue_id => v_iss_id,
    p_action => 'resolve',
    p_note => 'Junction repaired cleanly',
    p_resolution_storage_path => v_auth_roads::text || '/p10_res.jpg'
  );
  execute 'reset role';

  -- W4 & W5: Admin verifies resolved state, notifications, & live heatmap RPC
  perform set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_heat_cnt from public.get_heatmap(v_city_bhopal, v_cat_road, array['resolved']::public.issue_status[]);
  execute 'reset role';

  select status::text into v_final_status from public.issues where id = v_iss_id;
  select count(*) into v_cit_notif from public.notifications where user_id = v_cit_1 and issue_id = v_iss_id and type = 'resolved';

  insert into _test_results (name, expected, actual, passed)
  values (
    'Phase 10 Full E2E Workflows 1-6 (Report -> Duplicate Support -> Assign -> Resolve -> Map -> RBAC)',
    'status=resolved, rep=2, dup>=1, admin_notif>=1, cit_notif>=1, heat>=1, cit_blk=true, auth_blk=true',
    format(
      'status=%s, rep=%s, dup=%s, admin_notif=%s, cit_notif=%s, heat=%s, cit_blk=%s, auth_blk=%s',
      v_final_status, v_rep_after, v_dup_cnt, v_admin_notif, v_cit_notif, v_heat_cnt, v_cit_blocked, v_auth_blocked
    ),
    coalesce(
      v_final_status = 'resolved'
      and v_rep_after = 2
      and v_dup_cnt >= 1
      and v_admin_notif >= 1
      and v_cit_notif >= 1
      and v_heat_cnt >= 1
      and v_cit_blocked
      and v_auth_blocked,
      false
    )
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
