-- ============================================================================
-- Phase 1 Database Verification & Security Test Suite
-- Runs inside a transaction that rolls back at the end (no test data persists).
-- Returns a single results table + summary row at the end.
-- ============================================================================

begin;

create temp table _test_results (
  id serial primary key,
  name text not null,
  expected text not null,
  actual text not null,
  passed boolean not null
) on commit drop;

-- Setup test users, issues, reports, media, notifications
do $$
declare
  v_city_id uuid;
  v_cat_public uuid;
  v_cat_indiv uuid;
  v_citizen_a uuid := '11111111-1111-1111-1111-111111111111';
  v_citizen_b uuid := '22222222-2222-2222-2222-222222222222';
  v_admin uuid     := '33333333-3333-3333-3333-333333333333';
  v_issue_pub uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_issue_ind uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
begin
  select id into v_city_id from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_public from public.categories where slug = 'roads-potholes';
  select id into v_cat_indiv from public.categories where slug = 'water-supply';

  insert into auth.users (id, email)
  values
    (v_citizen_a, 'citizen_a@test.local'),
    (v_citizen_b, 'citizen_b@test.local'),
    (v_admin, 'admin@test.local')
  on conflict (id) do nothing;

  insert into public.profiles (id, full_name, role)
  values
    (v_citizen_a, 'Citizen A', 'citizen'),
    (v_citizen_b, 'Citizen B', 'citizen'),
    (v_admin, 'Admin User', 'admin')
  on conflict (id) do update set
    full_name = excluded.full_name,
    role = excluded.role;

  insert into public.issues (id, city_id, category_id, title, location, location_name, locality, created_by)
  values
    (
      v_issue_pub,
      v_city_id,
      v_cat_public,
      'Pothole near MP Nagar',
      extensions.st_setsrid(extensions.st_makepoint(77.43456, 23.23456), 4326)::extensions.geography,
      'Zone 1 Main Road',
      'MP Nagar',
      v_citizen_a
    ),
    (
      v_issue_ind,
      v_city_id,
      v_cat_indiv,
      'No water supply',
      extensions.st_setsrid(extensions.st_makepoint(77.43456, 23.23456), 4326)::extensions.geography,
      'House 12, Street 3',
      'Arera Colony',
      v_citizen_a
    );

  insert into public.reports (issue_id, user_id, kind, urgency, people_affected)
  values
    (v_issue_pub, v_citizen_a, 'original', 2, 5),
    (v_issue_ind, v_citizen_a, 'original', 3, 4);

  insert into public.media (issue_id, uploaded_by, purpose, media_type, storage_path)
  values
    (v_issue_pub, v_citizen_a, 'report', 'photo', v_citizen_a::text || '/a.jpg'),
    (v_issue_ind, v_citizen_a, 'report', 'photo', v_citizen_a::text || '/b.jpg');

  insert into public.notifications (id, user_id, issue_id, type)
  values
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', v_citizen_a, v_issue_pub, 'status_change'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', v_citizen_b, v_issue_pub, 'status_change');
end $$;

-- Check 1: RLS enabled on all 11 public tables
do $$
declare v_cnt int;
begin
  select count(*) into v_cnt
  from pg_tables
  where schemaname = 'public' and rowsecurity = false;

  insert into _test_results (name, expected, actual, passed)
  values ('1. RLS enabled on all 11 public tables', '0 tables without RLS', v_cnt || ' tables without RLS', v_cnt = 0);
end $$;

-- Check 2: Seed counts
do $$
declare
  v_cities int; v_depts int; v_cats int; v_settings int;
begin
  select count(*) into v_cities from public.cities;
  select count(*) into v_depts from public.departments;
  select count(*) into v_cats from public.categories;
  select count(*) into v_settings from public.settings;

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. Seed counts',
    'cities=1, depts=8, cats=13, settings>=12',
    format('cities=%s, depts=%s, cats=%s, settings=%s', v_cities, v_depts, v_cats, v_settings),
    (v_cities = 1 and v_depts = 8 and v_cats = 13 and v_settings >= 12)
  );
end $$;

-- Check 3: anon has no privilege on issues_public or any public table, and select fails
do $$
declare
  v_priv_count int;
  v_select_blocked boolean := false;
begin
  select count(*) into v_priv_count
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE');

  if has_table_privilege('anon', 'public.issues_public', 'SELECT') then
    v_priv_count := v_priv_count + 1;
  end if;

  begin
    execute 'set local role anon';
    execute 'perform 1 from public.issues_public limit 1';
  exception when others then
    v_select_blocked := true;
  end;
  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '3. anon has no table/view privileges and select fails',
    'privs=0, select_blocked=true',
    format('privs=%s, select_blocked=%s', v_priv_count, v_select_blocked),
    (v_priv_count = 0 and v_select_blocked)
  );
end $$;

-- Check 4: Citizen B cannot read Citizen A's issues or reports
do $$
declare v_issues int; v_reports int;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_issues from public.issues;
  select count(*) into v_reports from public.reports;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '4. Citizen B cannot read A issues or reports',
    'issues=0, reports=0',
    format('issues=%s, reports=%s', v_issues, v_reports),
    (v_issues = 0 and v_reports = 0)
  );
end $$;

-- Check 5: Citizen B CAN read A's non-individual media, CANNOT read individual media
do $$
declare v_pub_media int; v_ind_media int;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_pub_media from public.media where issue_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select count(*) into v_ind_media from public.media where issue_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '5. Citizen B reads non-individual media only',
    'public_media=1, indiv_media=0',
    format('public_media=%s, indiv_media=%s', v_pub_media, v_ind_media),
    (v_pub_media = 1 and v_ind_media = 0)
  );
end $$;

-- Check 6: Citizen cannot insert/update/delete on issues, reports, media, status_history
do $$
declare
  v_blocked int := 0;
  v_upd_rows int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    insert into public.issues (city_id, category_id, title, location, created_by)
    values ((select id from public.cities where name_en='Bhopal'), (select id from public.categories limit 1), 'x', extensions.st_makepoint(0,0)::extensions.geography, '22222222-2222-2222-2222-222222222222');
  exception when others then v_blocked := v_blocked + 1; end;

  update public.issues set title = 'hacked' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics v_upd_rows = row_count;
  if v_upd_rows = 0 then v_blocked := v_blocked + 1; end if;

  begin
    delete from public.issues where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.reports (issue_id, user_id, kind) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'support');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.media (issue_id, uploaded_by, purpose, media_type, storage_path) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'report', 'photo', 'x');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.status_history (issue_id, to_status, changed_by) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'verified', '22222222-2222-2222-2222-222222222222');
  exception when others then v_blocked := v_blocked + 1; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('6. Citizen cannot write issues/reports/media/status_history', '6 blocked', v_blocked || ' blocked', v_blocked = 6);
end $$;

-- Check 7: Citizen cannot change role (plain & crafted), CAN update full_name and language
do $$
declare
  v_role_blocked int := 0;
  v_own_updated boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    update public.profiles set role = 'admin' where id = '22222222-2222-2222-2222-222222222222';
  exception when others then v_role_blocked := v_role_blocked + 1; end;

  begin
    update public.profiles set full_name = 'B', role = 'admin' where id = '22222222-2222-2222-2222-222222222222';
  exception when others then v_role_blocked := v_role_blocked + 1; end;

  update public.profiles set full_name = 'Citizen B Updated', language = 'hi' where id = '22222222-2222-2222-2222-222222222222';
  v_own_updated := found;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '7. Citizen cannot change role, can update full_name & language',
    'role_blocked=2, own_updated=true',
    format('role_blocked=%s, own_updated=%s', v_role_blocked, v_own_updated),
    (v_role_blocked = 2 and v_own_updated)
  );
end $$;

-- Check 8: Citizen cannot update another user's profile
do $$
declare v_rows int;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  update public.profiles set full_name = 'Hacked A' where id = '11111111-1111-1111-1111-111111111111';
  get diagnostics v_rows = row_count;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('8. Citizen cannot update another profile', '0 rows updated', v_rows || ' rows updated', v_rows = 0);
end $$;

-- Check 9: Admin reads all issues, reports, media, profiles; updates an issue; cannot delete one
do $$
declare
  v_i int; v_r int; v_m int; v_p int;
  v_upd int := 0;
  v_del_blocked boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_i from public.issues;
  select count(*) into v_r from public.reports;
  select count(*) into v_m from public.media;
  select count(*) into v_p from public.profiles;

  update public.issues set status = 'verified' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics v_upd = row_count;

  begin
    delete from public.issues where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  exception when others then v_del_blocked := true; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '9. Admin reads all, updates issue, cannot delete issue',
    'i>=2, r>=2, m>=2, p>=3, upd=1, del_blocked=true',
    format('i=%s, r=%s, m=%s, p=%s, upd=%s, del_blocked=%s', v_i, v_r, v_m, v_p, v_upd, v_del_blocked),
    (v_i >= 2 and v_r >= 2 and v_m >= 2 and v_p >= 3 and v_upd = 1 and v_del_blocked)
  );
end $$;

-- Check 10 & 11: Citizen calling is_admin() gets false, and no infinite recursion on profiles
do $$
declare v_is_admin boolean; v_prof_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select public.is_admin() into v_is_admin;
  select count(*) into v_prof_cnt from public.profiles;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('10. Citizen calling is_admin() gets false', 'false', v_is_admin::text, v_is_admin = false);
  insert into _test_results (name, expected, actual, passed)
  values ('11. is_admin() causes no infinite recursion on profiles', '1 profile visible', v_prof_cnt || ' visible', v_prof_cnt = 1);
end $$;

-- Check 12: issues_public hides created_by, blurs individual coords & nulls location_name (locality stays), leaves public exact
do $$
declare
  v_has_created_by boolean;
  v_pub record;
  v_ind record;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'issues_public' and column_name = 'created_by'
  ) into v_has_created_by;

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select latitude, longitude, location_name, locality into v_pub
  from public.issues_public where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  select latitude, longitude, location_name, locality into v_ind
  from public.issues_public where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '12. issues_public privacy & no created_by',
    'no created_by, pub exact, ind blurred & location_name null',
    format('created_by=%s, pub=(%s,%s,%s), ind=(%s,%s,%s,%s)',
      v_has_created_by, v_pub.latitude, v_pub.longitude, v_pub.location_name,
      v_ind.latitude, v_ind.longitude, coalesce(v_ind.location_name, 'NULL'), v_ind.locality),
    (not v_has_created_by
     and v_pub.latitude = 23.23456 and v_pub.longitude = 77.43456 and v_pub.location_name = 'Zone 1 Main Road'
     and v_ind.latitude = 23.23 and v_ind.longitude = 77.43 and v_ind.location_name is null and v_ind.locality = 'Arera Colony')
  );
end $$;

-- Check 13: Citizen cannot read geocode_cache
do $$
declare v_blocked boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    execute 'perform 1 from public.geocode_cache limit 1';
  exception when others then v_blocked := true; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('13. Citizen cannot read geocode_cache', 'blocked=true', 'blocked=' || v_blocked, v_blocked);
end $$;

-- Check 14: Notifications: user reads only own, updates only read_at, cannot update other cols or others' rows
do $$
declare
  v_cnt int;
  v_upd_own int := 0;
  v_other_col_blocked boolean := false;
  v_upd_other int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_cnt from public.notifications;

  update public.notifications set read_at = now() where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  get diagnostics v_upd_own = row_count;

  begin
    update public.notifications set type = 'hacked' where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  exception when others then v_other_col_blocked := true; end;

  update public.notifications set read_at = now() where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  get diagnostics v_upd_other = row_count;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '14. Notifications own read & read_at-only update',
    'cnt=1, upd_own=1, other_col_blocked=true, upd_other=0',
    format('cnt=%s, upd_own=%s, other_col_blocked=%s, upd_other=%s', v_cnt, v_upd_own, v_other_col_blocked, v_upd_other),
    (v_cnt = 1 and v_upd_own = 1 and v_other_col_blocked and v_upd_other = 0)
  );
end $$;

-- Check 15: Unique (issue_id, user_id) & check constraints
do $$
declare v_rejected int := 0;
begin
  begin
    insert into public.reports (issue_id, user_id, kind) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'support');
  exception when unique_violation then v_rejected := v_rejected + 1; end;

  begin
    insert into public.categories (slug, name_en, name_hi, default_severity) values ('bad1', 'Bad1', 'Bad1', 0);
  exception when check_violation then v_rejected := v_rejected + 1; end;

  begin
    insert into public.categories (slug, name_en, name_hi, default_severity) values ('bad2', 'Bad2', 'Bad2', 6);
  exception when check_violation then v_rejected := v_rejected + 1; end;

  begin
    insert into public.reports (issue_id, user_id, kind, urgency) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'support', 4);
  exception when check_violation then v_rejected := v_rejected + 1; end;

  begin
    insert into public.reports (issue_id, user_id, kind, people_affected) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'support', 0);
  exception when check_violation then v_rejected := v_rejected + 1; end;

  insert into _test_results (name, expected, actual, passed)
  values ('15. Unique & check constraints', '5 rejected', v_rejected || ' rejected', v_rejected = 5);
end $$;

-- Check 16: Storage policies (direct SQL test on storage.objects)
do $$
declare
  v_own_ins boolean := false;
  v_other_ins_blocked boolean := false;
  v_b_reads_pub int := 0;
  v_b_reads_ind int := 0;
begin
  -- Insert storage objects for Citizen A as postgres to test SELECT rules
  insert into storage.objects (bucket_id, name, owner)
  values
    ('issue-media', '11111111-1111-1111-1111-111111111111/a.jpg', '11111111-1111-1111-1111-111111111111'),
    ('issue-media', '11111111-1111-1111-1111-111111111111/b.jpg', '11111111-1111-1111-1111-111111111111');

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('issue-media', '22222222-2222-2222-2222-222222222222/c.jpg', '22222222-2222-2222-2222-222222222222');
    v_own_ins := true;
  exception when others then v_own_ins := false; end;

  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('issue-media', '11111111-1111-1111-1111-111111111111/hack.jpg', '22222222-2222-2222-2222-222222222222');
  exception when others then v_other_ins_blocked := true; end;

  select count(*) into v_b_reads_pub from storage.objects where bucket_id = 'issue-media' and name = '11111111-1111-1111-1111-111111111111/a.jpg';
  select count(*) into v_b_reads_ind from storage.objects where bucket_id = 'issue-media' and name = '11111111-1111-1111-1111-111111111111/b.jpg';

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '16. Storage policies (own folder insert, media read rules)',
    'own_ins=true, other_blocked=true, b_pub=1, b_ind=0',
    format('own_ins=%s, other_blocked=%s, b_pub=%s, b_ind=%s', v_own_ins, v_other_ins_blocked, v_b_reads_pub, v_b_reads_ind),
    (v_own_ins and v_other_ins_blocked and v_b_reads_pub = 1 and v_b_reads_ind = 0)
  );
end $$;

-- Check 17: PostGIS reference table spatial_ref_sys is not in public
do $$
declare v_in_public boolean;
begin
  select exists (
    select 1 from pg_tables
    where schemaname = 'public' and tablename = 'spatial_ref_sys'
  ) into v_in_public;

  insert into _test_results (name, expected, actual, passed)
  values ('17. spatial_ref_sys not in public', 'false', v_in_public::text, not v_in_public);
end $$;

-- Final single result set: all checks + summary row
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
