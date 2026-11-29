-- ============================================================================
-- Phase 10 Backend Audit Verification Suite
-- Verifies migration 00018 fixes inside a rolled-back transaction:
--  1. Required settings keys exist without manual seed.sql
--  2. handle_new_user() preserves phone while ignoring client role injection
--  3. notification_settings flags govern status/progress notifications
-- ============================================================================

begin;

create temp table _test_results (
  id serial primary key,
  name text not null,
  expected text not null,
  actual text not null,
  passed boolean not null
) on commit drop;

-- Check 1: All required settings keys are populated by migrations
do $$
declare
  v_missing integer;
begin
  select count(*) into v_missing
  from (values
    ('priority_weights'),
    ('priority_caps'),
    ('priority_levels'),
    ('priority_scoring_weights'),
    ('priority_scoring_caps'),
    ('duplicate_radius_meters'),
    ('duplicate_text_similarity_min'),
    ('duplicate_max_results'),
    ('hotspot_cluster'),
    ('privacy_blur_decimals'),
    ('media_limits'),
    ('map_tile_url'),
    ('map_tile_attribution'),
    ('report_limits'),
    ('people_affected_options'),
    ('geocode'),
    ('notification_settings')
  ) as req(k)
  where not exists (select 1 from public.settings s where s.key = req.k);

  insert into _test_results (name, expected, actual, passed)
  values ('1. All required settings keys seeded by migrations', 'missing=0', 'missing=' || v_missing, v_missing = 0);
end $$;

-- Check 2: handle_new_user() copies phone & forces role='citizen' despite raw_user_meta_data role='admin'
do $$
declare
  v_uid uuid := 'b1000000-0000-0000-0000-000000000001';
  v_prof public.profiles;
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (
    v_uid,
    'audit_signup@test.local',
    '{"full_name":"Audit Citizen","phone":"+91 9998887776","language":"hi","role":"admin"}'::jsonb
  );

  select * into v_prof from public.profiles where id = v_uid;

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. handle_new_user saves phone & refuses role escalation',
    'role=citizen, phone=+91 9998887776, lang=hi',
    format('role=%s, phone=%s, lang=%s', v_prof.role, coalesce(v_prof.phone, 'NULL'), v_prof.language),
    coalesce(v_prof.role = 'citizen'::public.user_role and v_prof.phone = '+91 9998887776' and v_prof.language = 'hi'::public.language_code, false)
  );
end $$;

-- Check 3: notification_settings flags govern transition_issue_status progress & status notifications
do $$
declare
  v_admin uuid := 'b2000000-0000-0000-0000-000000000001';
  v_cit uuid := 'b1000000-0000-0000-0000-000000000001';
  v_city uuid;
  v_dept uuid := '00000000-0000-0000-0001-000000000001';
  v_cat uuid;
  v_iss uuid := 'b9000000-0000-0000-0000-000000000001';
  v_cnt_before integer;
  v_cnt_suppressed integer;
begin
  select id into v_city from public.cities where is_active = true limit 1;
  select id into v_cat from public.categories where slug = 'roads-potholes';

  insert into auth.users (id, email) values (v_admin, 'audit_admin@test.local');
  update public.profiles set role = 'admin', is_active = true where id = v_admin;

  insert into public.issues (id, city_id, category_id, department_id, title, location, status, created_by)
  values (
    v_iss, v_city, v_cat, v_dept, 'Audit Notif Toggle',
    extensions.st_setsrid(extensions.st_makepoint(77.434, 23.233), 4326)::extensions.geography,
    'assigned', v_cit
  );
  insert into public.reports (issue_id, user_id, kind, description, urgency, people_affected)
  values (v_iss, v_cit, 'original', 'Test toggle', 2, 1);

  -- Disable citizen notifications temporarily
  update public.settings
  set value = '{"notify_admins_on_new_issue": false, "notify_citizens_on_status": false, "notify_citizens_on_progress_note": false}'::jsonb
  where key = 'notification_settings';

  select count(*) into v_cnt_before from public.notifications where issue_id = v_iss and user_id = v_cit;

  perform set_config('request.jwt.claims', '{"sub":"b2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'progress_note', p_note => 'Silent crew note');
  perform * from public.transition_issue_status(p_issue_id => v_iss, p_action => 'start_progress', p_note => 'Silent start');
  execute 'reset role';

  select count(*) into v_cnt_suppressed from public.notifications where issue_id = v_iss and user_id = v_cit;

  insert into _test_results (name, expected, actual, passed)
  values (
    '3. notification_settings toggles suppress citizen progress/status notifications when disabled',
    'before=0, after=0',
    format('before=%s, after=%s', v_cnt_before, v_cnt_suppressed),
    (v_cnt_before = 0 and v_cnt_suppressed = 0)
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
