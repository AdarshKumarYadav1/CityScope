-- ============================================================================
-- Phase 3 Database Verification & Reporting Test Suite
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
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_cit_b uuid := '22222222-2222-2222-2222-222222222222';
begin
  insert into auth.users (id, email)
  values
    (v_cit_a, 'p3_a@test.local'),
    (v_cit_b, 'p3_b@test.local')
  on conflict (id) do nothing;

  insert into storage.objects (bucket_id, name, owner, metadata)
  values
    ('issue-media', v_cit_a::text || '/valid_photo.jpg', v_cit_a, '{"mimetype":"image/jpeg","size":102400}'::jsonb),
    ('issue-media', v_cit_a::text || '/big_photo.jpg', v_cit_a, '{"mimetype":"image/jpeg","size":2097152}'::jsonb),
    ('issue-media', v_cit_a::text || '/big_video.mp4', v_cit_a, '{"mimetype":"video/mp4","size":31457280}'::jsonb),
    ('issue-media', v_cit_b::text || '/other_photo.jpg', v_cit_b, '{"mimetype":"image/jpeg","size":102400}'::jsonb);

  insert into public.geocode_cache (key, response)
  values (
    public.geocode_cache_key(23.2332, 77.4343),
    '{"location_name":"Maharana Pratap Nagar, Bhopal","locality":"Maharana Pratap Nagar","upstream_called_at":"2026-11-29T00:00:00Z"}'::jsonb
  )
  on conflict (key) do update set response = excluded.response;
end $$;

-- Check 1: Citizen submits through submit_new_issue; creates issue, report, media, status_history
do $$
declare
  v_cat uuid;
  v_bhopal uuid;
  v_issue_id uuid;
  v_issue record;
  v_rep_cnt int;
  v_med_cnt int;
  v_hist_cnt int;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';
  select id into v_bhopal from public.cities where name_en = 'Bhopal';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  v_issue_id := public.submit_new_issue(
    v_cat,
    'Deep pothole on main road',
    'Near petrol pump',
    23.2332,
    77.4343,
    2::smallint,
    10,
    '[{"storage_path":"11111111-1111-1111-1111-111111111111/valid_photo.jpg"}]'::jsonb
  );

  execute 'reset role';

  select city_id, created_by, status::text, location_name, locality into v_issue
  from public.issues where id = v_issue_id;

  select count(*) into v_rep_cnt from public.reports where issue_id = v_issue_id and kind = 'original';
  select count(*) into v_med_cnt from public.media where issue_id = v_issue_id and purpose = 'report' and media_type = 'photo';
  select count(*) into v_hist_cnt from public.status_history where issue_id = v_issue_id and from_status is null and to_status = 'reported';

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. submit_new_issue creates issue, report, media, status_history',
    'all created, city=Bhopal, created_by=A',
    format('city_ok=%s, by_ok=%s, rep=%s, med=%s, hist=%s', v_issue.city_id = v_bhopal, v_issue.created_by = '11111111-1111-1111-1111-111111111111', v_rep_cnt, v_med_cnt, v_hist_cnt),
    (v_issue.city_id = v_bhopal and v_issue.created_by = '11111111-1111-1111-1111-111111111111' and v_issue.status = 'reported' and v_rep_cnt = 1 and v_med_cnt = 1 and v_hist_cnt = 1)
  );
end $$;

-- Check 2: anon cannot execute submit_new_issue
do $$
declare v_exec boolean;
begin
  v_exec := has_function_privilege('anon', 'public.submit_new_issue(uuid,text,text,double precision,double precision,smallint,integer,jsonb)', 'EXECUTE');
  insert into _test_results (name, expected, actual, passed)
  values ('2. anon cannot execute submit_new_issue', 'false', v_exec::text, not v_exec);
end $$;

-- Check 3: Point outside active city bounds refused; inactive city ignored
do $$
declare
  v_cat uuid;
  v_out_refused boolean := false;
  v_inact_refused boolean := false;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  insert into public.cities (id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east, is_active)
  values (
    '00000000-0000-0000-0000-000000000099',
    'InactiveCity',
    'निष्क्रिय',
    extensions.st_setsrid(extensions.st_makepoint(75.8577, 22.7196), 4326)::extensions.geography,
    22.60, 75.75, 22.80, 75.95, false
  );

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, 'Outside', null, 19.0760, 72.8777, 2::smallint, 1, '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_OUTSIDE_CITY%' then v_out_refused := true; end if;
  end;

  begin
    perform public.submit_new_issue(v_cat, 'Inactive city', null, 22.7196, 75.8577, 2::smallint, 1, '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_OUTSIDE_CITY%' then v_inact_refused := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('3. Outside active city refused & inactive city ignored', 'out=true, inact=true', format('out=%s, inact=%s', v_out_refused, v_inact_refused), v_out_refused and v_inact_refused);
end $$;

-- Check 4: Unknown or inactive category refused
do $$
declare
  v_inact_cat uuid;
  v_unk_refused boolean := false;
  v_inact_refused boolean := false;
begin
  insert into public.categories (slug, name_en, name_hi, default_severity, is_active)
  values ('temp-inactive', 'Temp', 'अस्थायी', 2, false)
  returning id into v_inact_cat;

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue('99999999-9999-9999-9999-999999999999', 'Bad cat', null, 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_INVALID_CATEGORY%' then v_unk_refused := true; end if;
  end;

  begin
    perform public.submit_new_issue(v_inact_cat, 'Inactive cat', null, 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_INVALID_CATEGORY%' then v_inact_refused := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('4. Unknown & inactive category refused', 'unk=true, inact=true', format('unk=%s, inact=%s', v_unk_refused, v_inact_refused), v_unk_refused and v_inact_refused);
end $$;

-- Check 5: Empty & over-length title refused, over-length description refused
do $$
declare
  v_cat uuid;
  v_empty_ref boolean := false;
  v_long_title_ref boolean := false;
  v_long_desc_ref boolean := false;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, '   ', null, 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_TITLE_REQUIRED%' then v_empty_ref := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, repeat('a', 121), null, 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_TITLE_TOO_LONG%' then v_long_title_ref := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'Valid title', repeat('b', 1001), 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_DESCRIPTION_TOO_LONG%' then v_long_desc_ref := true; end if; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('5. Empty/over-length title & over-length description refused', 'all 3 refused', format('empty=%s, title=%s, desc=%s', v_empty_ref, v_long_title_ref, v_long_desc_ref), v_empty_ref and v_long_title_ref and v_long_desc_ref);
end $$;

-- Check 6: Urgency 0 and 4 refused, people_affected not in options refused
do $$
declare
  v_cat uuid;
  v_u0 boolean := false; v_u4 boolean := false; v_pa boolean := false;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 0::smallint, 1, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_INVALID_URGENCY%' then v_u0 := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 4::smallint, 1, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_INVALID_URGENCY%' then v_u4 := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 7, '[]'::jsonb);
  exception when others then if sqlerrm like '%ERR_INVALID_PEOPLE_AFFECTED%' then v_pa := true; end if; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('6. Urgency 0/4 & invalid people_affected refused', 'u0=true, u4=true, pa=true', format('u0=%s, u4=%s, pa=%s', v_u0, v_u4, v_pa), v_u0 and v_u4 and v_pa);
end $$;

-- Check 7: Invalid media path, nonexistent object, oversized image/video, too many items refused
do $$
declare
  v_cat uuid;
  v_other boolean := false; v_missing boolean := false; v_big_img boolean := false; v_big_vid boolean := false; v_too_many boolean := false;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"22222222-2222-2222-2222-222222222222/other_photo.jpg"}]'::jsonb);
  exception when others then if sqlerrm like '%ERR_INVALID_MEDIA_PATH%' then v_other := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"11111111-1111-1111-1111-111111111111/missing.jpg"}]'::jsonb);
  exception when others then if sqlerrm like '%ERR_MEDIA_NOT_FOUND%' then v_missing := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"11111111-1111-1111-1111-111111111111/big_photo.jpg"}]'::jsonb);
  exception when others then if sqlerrm like '%ERR_IMAGE_TOO_LARGE%' then v_big_img := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"11111111-1111-1111-1111-111111111111/big_video.mp4"}]'::jsonb);
  exception when others then if sqlerrm like '%ERR_VIDEO_TOO_LARGE%' then v_big_vid := true; end if; end;

  begin
    perform public.submit_new_issue(v_cat, 'T', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"11111111-1111-1111-1111-111111111111/valid_photo.jpg"},{"storage_path":"11111111-1111-1111-1111-111111111111/valid_photo.jpg"}]'::jsonb);
  exception when others then if sqlerrm like '%ERR_TOO_MANY_MEDIA%' then v_too_many := true; end if; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '7. Invalid media path, missing, oversized img/vid, too many refused',
    'all 5 refused',
    format('other=%s, miss=%s, img=%s, vid=%s, many=%s', v_other, v_missing, v_big_img, v_big_vid, v_too_many),
    v_other and v_missing and v_big_img and v_big_vid and v_too_many
  );
end $$;

-- Check 8: Atomicity when media is invalid (no issue/report/media row remains)
do $$
declare
  v_cat uuid;
  v_before int;
  v_after int;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';
  select count(*) into v_before from public.issues;

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, 'Atomic check title', null, 23.25, 77.41, 2::smallint, 1, '[{"storage_path":"11111111-1111-1111-1111-111111111111/missing.jpg"}]'::jsonb);
  exception when others then null; end;

  execute 'reset role';

  select count(*) into v_after from public.issues;
  insert into _test_results (name, expected, actual, passed)
  values ('8. Invalid media leaves no partial issue row (atomicity)', format('count=%s', v_before), format('count=%s', v_after), v_before = v_after);
end $$;

-- Check 9: Names read from geocode_cache when present, null (still saved) when absent
do $$
declare
  v_cat uuid;
  v_id_cached uuid;
  v_id_miss uuid;
  v_cached record;
  v_miss record;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  v_id_cached := public.submit_new_issue(v_cat, 'Cached pin', null, 23.2332, 77.4343, 2::smallint, 1, '[]'::jsonb);
  v_id_miss := public.submit_new_issue(v_cat, 'Uncached pin', null, 23.2100, 77.4100, 2::smallint, 1, '[]'::jsonb);

  execute 'reset role';

  select location_name, locality into v_cached from public.issues where id = v_id_cached;
  select location_name, locality into v_miss from public.issues where id = v_id_miss;

  insert into _test_results (name, expected, actual, passed)
  values (
    '9. Names from geocode_cache when present, null when absent',
    'cached=Maharana Pratap Nagar, miss=NULL',
    format('cached=%s, miss=%s', coalesce(v_cached.locality, 'NULL'), coalesce(v_miss.locality, 'NULL')),
    (v_cached.location_name = 'Maharana Pratap Nagar, Bhopal' and v_cached.locality = 'Maharana Pratap Nagar' and v_miss.location_name is null and v_miss.locality is null)
  );
end $$;

-- Check 10: Direct insert into issues, reports, media, status_history still refused for citizen
do $$
declare v_blocked int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    insert into public.issues (city_id, category_id, title, location, created_by)
    values ((select id from public.cities limit 1), (select id from public.categories limit 1), 'x', extensions.st_makepoint(77.4,23.2)::extensions.geography, '11111111-1111-1111-1111-111111111111');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.reports (issue_id, user_id, kind) values ('00000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'original');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.media (issue_id, uploaded_by, purpose, media_type, storage_path) values ('00000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'report', 'photo', 'x');
  exception when others then v_blocked := v_blocked + 1; end;

  begin
    insert into public.status_history (issue_id, to_status, changed_by) values ('00000000-0000-0000-0000-000000000001', 'reported', '11111111-1111-1111-1111-111111111111');
  exception when others then v_blocked := v_blocked + 1; end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('10. Direct inserts still refused for citizen', '4 blocked', v_blocked || ' blocked', v_blocked = 4);
end $$;

-- Check 11: Cache-key function rounding edge cases
do $$
declare v_k1 text; v_k2 text; v_k3 text;
begin
  v_k1 := public.geocode_cache_key(23.25994, 77.41265);
  v_k2 := public.geocode_cache_key(23.25, 77.4);
  v_k3 := public.geocode_cache_key(-0.00001, 0.00001);

  insert into _test_results (name, expected, actual, passed)
  values (
    '11. geocode_cache_key rounding & trailing zeros',
    '23.2599,77.4127 | 23.2500,77.4000 | 0.0000,0.0000',
    format('%s | %s | %s', v_k1, v_k2, v_k3),
    (v_k1 = '23.2599,77.4127' and v_k2 = '23.2500,77.4000' and v_k3 = '0.0000,0.0000')
  );
end $$;

-- Check 12: Throttle function and cache not accessible to authenticated or anon
do $$
declare
  v_t_anon boolean; v_t_auth boolean; v_tbl_anon boolean; v_tbl_auth boolean; v_cache_auth boolean;
begin
  v_t_anon := has_function_privilege('anon', 'public.reserve_geocode_slot()', 'EXECUTE');
  v_t_auth := has_function_privilege('authenticated', 'public.reserve_geocode_slot()', 'EXECUTE');
  v_tbl_anon := has_table_privilege('anon', 'public.geocode_rate_limit', 'SELECT,INSERT,UPDATE,DELETE');
  v_tbl_auth := has_table_privilege('authenticated', 'public.geocode_rate_limit', 'SELECT,INSERT,UPDATE,DELETE');
  v_cache_auth := has_table_privilege('authenticated', 'public.geocode_cache', 'SELECT,INSERT,UPDATE,DELETE');

  insert into _test_results (name, expected, actual, passed)
  values (
    '12. Throttle & geocode_cache inaccessible to anon/authenticated',
    'all false',
    format('t_anon=%s, t_auth=%s, tbl_anon=%s, tbl_auth=%s, cache_auth=%s', v_t_anon, v_t_auth, v_tbl_anon, v_tbl_auth, v_cache_auth),
    (not v_t_anon and not v_t_auth and not v_tbl_anon and not v_tbl_auth and not v_cache_auth)
  );
end $$;

-- Check 13: Expired geocode_cache (> 48h) is ignored by submit_new_issue
do $$
declare
  v_cat uuid;
  v_issue_id uuid;
  v_rec record;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';

  insert into public.geocode_cache (key, response, created_at)
  values (
    public.geocode_cache_key(23.2400, 77.4400),
    '{"location_name":"Expired Place, Bhopal","locality":"Expired Locality"}'::jsonb,
    now() - interval '49 hours'
  )
  on conflict (key) do update set
    response = excluded.response,
    created_at = excluded.created_at;

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  v_issue_id := public.submit_new_issue(v_cat, 'Expired cache pin', null, 23.2400, 77.4400, 2::smallint, 1, '[]'::jsonb);

  execute 'reset role';

  select location_name, locality into v_rec from public.issues where id = v_issue_id;
  insert into _test_results (name, expected, actual, passed)
  values (
    '13. Expired geocode_cache (>48h) ignored in submit_new_issue',
    'location_name=NULL, locality=NULL',
    format('location_name=%s, locality=%s', coalesce(v_rec.location_name, 'NULL'), coalesce(v_rec.locality, 'NULL')),
    (v_rec.location_name is null and v_rec.locality is null)
  );
end $$;

-- Check 14: reserve_geocode_slot refuses without advancing next_allowed_at when wait > max_wait_ms
do $$
declare
  v_before timestamptz;
  v_after timestamptz;
  v_slot record;
begin
  update public.geocode_rate_limit set next_allowed_at = clock_timestamp() + interval '10 seconds' where id = 1;
  select next_allowed_at into v_before from public.geocode_rate_limit where id = 1;

  select * into v_slot from public.reserve_geocode_slot();
  select next_allowed_at into v_after from public.geocode_rate_limit where id = 1;

  insert into _test_results (name, expected, actual, passed)
  values (
    '14. reserve_geocode_slot refuses when wait > max_wait_ms without advancing',
    'slot_at=NULL, unchanged=true',
    format('slot_at=%s, unchanged=%s', coalesce(v_slot.slot_at::text, 'NULL'), v_before = v_after),
    (v_slot.slot_at is null and v_before = v_after)
  );
end $$;

-- Check 15: Missing setting fails loudly with ERR_SETTINGS_MISSING
do $$
declare
  v_cat uuid;
  v_failed boolean := false;
begin
  select id into v_cat from public.categories where slug = 'roads-potholes';
  delete from public.settings where key = 'report_limits';

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_new_issue(v_cat, 'No settings', null, 23.25, 77.41, 2::smallint, 1, '[]'::jsonb);
  exception when others then
    if sqlerrm like '%ERR_SETTINGS_MISSING%' then v_failed := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('15. Missing setting raises ERR_SETTINGS_MISSING loudly', 'true', v_failed::text, v_failed);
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
