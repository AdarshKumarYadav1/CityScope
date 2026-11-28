-- ============================================================================
-- Phase 4 Database Verification: Duplicate Detection & Community Support Suite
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

-- Setup test users, storage objects, geocode cache, and seed test issues
do $$
declare
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_cit_b uuid := '22222222-2222-2222-2222-222222222222';
  v_cit_c uuid := '33333333-3333-3333-3333-333333333333';
  v_cit_d uuid := '44444444-4444-4444-4444-444444444444';
begin
  insert into auth.users (id, email)
  values
    (v_cit_a, 'p4_a@test.local'),
    (v_cit_b, 'p4_b@test.local'),
    (v_cit_c, 'p4_c@test.local'),
    (v_cit_d, 'p4_d@test.local')
  on conflict (id) do nothing;

  insert into storage.objects (bucket_id, name, owner, metadata)
  values
    ('issue-media', v_cit_a::text || '/p4_valid.jpg', v_cit_a, '{"mimetype":"image/jpeg","size":102400}'::jsonb),
    ('issue-media', v_cit_b::text || '/p4_valid_b.jpg', v_cit_b, '{"mimetype":"image/jpeg","size":102400}'::jsonb),
    ('issue-media', v_cit_b::text || '/p4_big.jpg', v_cit_b, '{"mimetype":"image/jpeg","size":2097152}'::jsonb)
  on conflict do nothing;

  insert into public.geocode_cache (key, response)
  values
    (
      public.geocode_cache_key(23.2332, 77.4343),
      '{"location_name":"Zone 1 Main Road, MP Nagar, Bhopal","locality":"MP Nagar","upstream_called_at":"2026-11-29T00:00:00Z"}'::jsonb
    ),
    (
      public.geocode_cache_key(23.2156, 77.4305),
      '{"location_name":"E-4 Sector, Arera Colony, Bhopal","locality":"Arera Colony","upstream_called_at":"2026-11-29T00:00:00Z"}'::jsonb
    ),
    (
      public.geocode_cache_key(23.2600, 77.4100),
      '{"location_name":"House 42, Lane 3, Shastri Nagar, Bhopal","locality":"Shastri Nagar","upstream_called_at":"2026-11-29T00:00:00Z"}'::jsonb
    )
  on conflict (key) do update set
    response = excluded.response,
    created_at = now();
end $$;

-- Checks 1-5: Nearby match, far excluded, different category excluded, resolved & rejected excluded
do $$
declare
  v_city_id uuid;
  v_cat_road uuid;
  v_cat_light uuid;
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_id_near uuid := 'a0000000-0000-0000-0000-000000000001';
  v_id_far uuid := 'a0000000-0000-0000-0000-000000000002';
  v_id_other_cat uuid := 'a0000000-0000-0000-0000-000000000003';
  v_id_resolved uuid := 'a0000000-0000-0000-0000-000000000004';
  v_id_rejected uuid := 'a0000000-0000-0000-0000-000000000005';
  v_id_in_progress uuid := 'a0000000-0000-0000-0000-000000000006';
  v_matched_ids uuid[];
  v_near_found boolean;
  v_in_prog_found boolean;
  v_far_excluded boolean;
  v_diff_cat_excluded boolean;
  v_resolved_excluded boolean;
  v_rejected_excluded boolean;
begin
  select id into v_city_id from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';
  select id into v_cat_light from public.categories where slug = 'streetlights';

  insert into public.issues (id, city_id, category_id, title, location, location_name, locality, status, created_by)
  values
    (v_id_near, v_city_id, v_cat_road, 'Deep pothole near petrol pump', extensions.st_setsrid(extensions.st_makepoint(77.4344, 23.2334), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'reported', v_cit_a),
    (v_id_in_progress, v_city_id, v_cat_road, 'Road repair pending', extensions.st_setsrid(extensions.st_makepoint(77.4345, 23.2335), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'in_progress', v_cit_a),
    (v_id_far, v_city_id, v_cat_road, 'Deep pothole far away', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2360), 4326)::extensions.geography, 'Far Road', 'MP Nagar', 'reported', v_cit_a),
    (v_id_other_cat, v_city_id, v_cat_light, 'Deep pothole streetlight broken', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'reported', v_cit_a),
    (v_id_resolved, v_city_id, v_cat_road, 'Deep pothole resolved', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'resolved', v_cit_a),
    (v_id_rejected, v_city_id, v_cat_road, 'Deep pothole rejected', extensions.st_setsrid(extensions.st_makepoint(77.4343, 23.2332), 4326)::extensions.geography, 'Zone 1', 'MP Nagar', 'rejected', v_cit_a);

  insert into public.reports (issue_id, user_id, kind, urgency, people_affected)
  values
    (v_id_near, v_cit_a, 'original', 2, 5),
    (v_id_in_progress, v_cit_a, 'original', 2, 1),
    (v_id_far, v_cit_a, 'original', 2, 1),
    (v_id_other_cat, v_cit_a, 'original', 2, 1),
    (v_id_resolved, v_cit_a, 'original', 2, 1),
    (v_id_rejected, v_cit_a, 'original', 2, 1);

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select array_agg(f.issue_id)
  into v_matched_ids
  from public.find_similar_issues(v_cat_road, 23.2332, 77.4343, 'Deep pothole near petrol pump') f;

  execute 'reset role';

  v_near_found := v_id_near = any(coalesce(v_matched_ids, array[]::uuid[]));
  v_in_prog_found := v_id_in_progress = any(coalesce(v_matched_ids, array[]::uuid[]));
  v_far_excluded := not (v_id_far = any(coalesce(v_matched_ids, array[]::uuid[])));
  v_diff_cat_excluded := not (v_id_other_cat = any(coalesce(v_matched_ids, array[]::uuid[])));
  v_resolved_excluded := not (v_id_resolved = any(coalesce(v_matched_ids, array[]::uuid[])));
  v_rejected_excluded := not (v_id_rejected = any(coalesce(v_matched_ids, array[]::uuid[])));

  insert into _test_results (name, expected, actual, passed)
  values
    ('1. Nearby issues in same category detected (reported & in_progress)', 'near=true, in_prog=true', format('near=%s, in_prog=%s', v_near_found, v_in_prog_found), v_near_found and v_in_prog_found),
    ('2. Far-away issues (> radius) excluded', 'true', v_far_excluded::text, v_far_excluded),
    ('3. Different-category issues excluded', 'true', v_diff_cat_excluded::text, v_diff_cat_excluded),
    ('4. Resolved issues excluded', 'true', v_resolved_excluded::text, v_resolved_excluded),
    ('5. Rejected issues excluded', 'true', v_rejected_excluded::text, v_rejected_excluded);
end $$;

-- Check 6: Issues in different cities excluded (even within duplicate radius across city boundary)
do $$
declare
  v_cat_road uuid;
  v_city2_id uuid := '00000000-0000-0000-0000-000000000002';
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_id_city2 uuid := 'b0000000-0000-0000-0000-000000000001';
  v_cnt integer;
begin
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  insert into public.cities (id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east, is_active)
  values (
    v_city2_id,
    'NorthTown',
    'उत्तरी नगर',
    extensions.st_setsrid(extensions.st_makepoint(77.4126, 23.4200), 4326)::extensions.geography,
    23.3501, 77.30, 23.50, 77.55, true
  );

  -- Place issue 44 meters north of Bhopal northern border (23.3502 vs query 23.3498)
  insert into public.issues (id, city_id, category_id, title, location, status, created_by)
  values (
    v_id_city2,
    v_city2_id,
    v_cat_road,
    'Border pothole in NorthTown',
    extensions.st_setsrid(extensions.st_makepoint(77.4126, 23.3502), 4326)::extensions.geography,
    'reported',
    v_cit_a
  );
  insert into public.reports (issue_id, user_id, kind) values (v_id_city2, v_cit_a, 'original');

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_cnt
  from public.find_similar_issues(v_cat_road, 23.3498, 77.4126, 'Border pothole in NorthTown') f
  where f.issue_id = v_id_city2;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values ('6. Issues in different cities excluded even within 100m', '0', v_cnt::text, v_cnt = 0);
end $$;

-- Checks 7-9: Distance ranking priority, locality + title similarity tiebreakers, similar-title threshold & max_results
do $$
declare
  v_city_id uuid;
  v_cat_road uuid;
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_rank_near uuid := 'c0000000-0000-0000-0000-000000000001';
  v_rank_far uuid := 'c0000000-0000-0000-0000-000000000002';
  v_tie_loc uuid := 'c0000000-0000-0000-0000-000000000003';
  v_tie_sim uuid := 'c0000000-0000-0000-0000-000000000004';
  v_tie_low uuid := 'c0000000-0000-0000-0000-000000000005';
  v_ordered uuid[];
  v_tie_ordered uuid[];
  v_sim_true boolean;
  v_sim_false boolean;
  v_sim_strict boolean;
  v_max_cnt integer;
begin
  select id into v_city_id from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  -- Clean prior MP Nagar / test issues around 23.2156, 77.4305 (Arera Colony cache) for isolated ranking check
  insert into public.issues (id, city_id, category_id, title, location, locality, status, created_by)
  values
    -- Near (~11m) with unrelated title & non-matching locality
    (v_rank_near, v_city_id, v_cat_road, 'Cracked asphalt near corner', extensions.st_setsrid(extensions.st_makepoint(77.4305, 23.2157), 4326)::extensions.geography, 'Other Area', 'verified', v_cit_a),
    -- Far (~55m) with exact matching title & matching locality
    (v_rank_far, v_city_id, v_cat_road, 'Broken divider near bus stop', extensions.st_setsrid(extensions.st_makepoint(77.4305, 23.2161), 4326)::extensions.geography, 'Arera Colony', 'assigned', v_cit_a);

  insert into public.reports (issue_id, user_id, kind)
  values (v_rank_near, v_cit_a, 'original'), (v_rank_far, v_cit_a, 'original');

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select array_agg(f.issue_id order by f.ord)
  into v_ordered
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider near bus stop') with ordinality as f(
    issue_id, category_id, title, status, supporter_count, report_count, total_people_affected,
    distance_meters, location_name, locality, is_title_similar, is_individual, created_at,
    already_supported, is_own_issue, ord
  )
  where f.issue_id in (v_rank_near, v_rank_far);

  execute 'reset role';

  -- Now insert 3 equidistant (0m at 23.2156, 77.4305) issues to verify locality & title similarity tie-breakers
  insert into public.issues (id, city_id, category_id, title, location, locality, status, created_by)
  values
    (v_tie_loc, v_city_id, v_cat_road, 'Completely unrelated text', extensions.st_setsrid(extensions.st_makepoint(77.4305, 23.2156), 4326)::extensions.geography, 'Arera Colony', 'reported', v_cit_a),
    (v_tie_sim, v_city_id, v_cat_road, 'Broken divider near bus stop', extensions.st_setsrid(extensions.st_makepoint(77.4305, 23.2156), 4326)::extensions.geography, 'Different Locality', 'reported', v_cit_a),
    (v_tie_low, v_city_id, v_cat_road, 'Zebra crossing faded', extensions.st_setsrid(extensions.st_makepoint(77.4305, 23.2156), 4326)::extensions.geography, 'Different Locality', 'reported', v_cit_a);

  insert into public.reports (issue_id, user_id, kind)
  values (v_tie_loc, v_cit_a, 'original'), (v_tie_sim, v_cit_a, 'original'), (v_tie_low, v_cit_a, 'original');

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select array_agg(f.issue_id order by f.ord)
  into v_tie_ordered
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider near bus stop') with ordinality as f(
    issue_id, category_id, title, status, supporter_count, report_count, total_people_affected,
    distance_meters, location_name, locality, is_title_similar, is_individual, created_at,
    already_supported, is_own_issue, ord
  )
  where f.issue_id in (v_tie_loc, v_tie_sim, v_tie_low);

  select f.is_title_similar into v_sim_true
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider at bus stop') f
  where f.issue_id = v_tie_sim;

  select f.is_title_similar into v_sim_false
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider at bus stop') f
  where f.issue_id = v_tie_low;

  execute 'reset role';

  -- Raise similarity threshold to 0.95 and verify partial title match becomes false, and verify duplicate_max_results
  update public.settings set value = '0.95'::jsonb where key = 'duplicate_text_similarity_min';
  update public.settings set value = '2'::jsonb where key = 'duplicate_max_results';

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select f.is_title_similar into v_sim_strict
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider at bus stop') f
  where f.issue_id = v_tie_sim;

  select count(*) into v_max_cnt
  from public.find_similar_issues(v_cat_road, 23.2156, 77.4305, 'Broken divider at bus stop');

  execute 'reset role';

  -- Restore default settings for remaining tests
  update public.settings set value = '0.3'::jsonb where key = 'duplicate_text_similarity_min';
  update public.settings set value = '5'::jsonb where key = 'duplicate_max_results';

  insert into _test_results (name, expected, actual, passed)
  values
    ('7. Ranking prioritizes geographical distance over title/locality', format('[%s,%s]', v_rank_near, v_rank_far), coalesce(v_ordered::text, 'NULL'), coalesce(v_ordered[1] = v_rank_near and v_ordered[2] = v_rank_far, false)),
    ('8. Equal-distance tie-breakers use locality match then title similarity', format('[%s,%s,%s]', v_tie_loc, v_tie_sim, v_tie_low), coalesce(v_tie_ordered::text, 'NULL'), coalesce(v_tie_ordered[1] = v_tie_loc and v_tie_ordered[2] = v_tie_sim and v_tie_ordered[3] = v_tie_low, false)),
    ('9. is_title_similar follows threshold & respects max_results', 'true, false, false, 2', format('%s, %s, %s, %s', coalesce(v_sim_true::text, 'NULL'), coalesce(v_sim_false::text, 'NULL'), coalesce(v_sim_strict::text, 'NULL'), v_max_cnt), coalesce(v_sim_true and not v_sim_false and not v_sim_strict and v_max_cnt = 2, false));
end $$;

-- Checks 10-15: submit_report support, no second issue, repeat support refused, self-support refused, resolved/rejected refused
do $$
declare
  v_id_near uuid := 'a0000000-0000-0000-0000-000000000001';
  v_id_resolved uuid := 'a0000000-0000-0000-0000-000000000004';
  v_id_rejected uuid := 'a0000000-0000-0000-0000-000000000005';
  v_issues_before integer;
  v_issues_after integer;
  v_res_b record;
  v_res_c record;
  v_pub_rec record;
  v_dup_refused boolean := false;
  v_self_refused boolean := false;
  v_resolved_refused boolean := false;
  v_rejected_refused boolean := false;
begin
  select count(*) into v_issues_before from public.issues;

  -- Citizen B supports with explicit urgency=3 and people_affected=10
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_res_b
  from public.submit_report(
    p_issue_id => v_id_near,
    p_urgency => 3::smallint,
    p_people_affected => 10
  );

  -- Repeat support by Citizen B refused (unique_violation -> ERR_ALREADY_SUPPORTED)
  begin
    perform public.submit_report(p_issue_id => v_id_near);
  exception when others then
    if sqlerrm like '%ERR_ALREADY_SUPPORTED%' then v_dup_refused := true; end if;
  end;

  -- Supporting resolved issue refused
  begin
    perform public.submit_report(p_issue_id => v_id_resolved);
  exception when others then
    if sqlerrm like '%ERR_ISSUE_RESOLVED%' then v_resolved_refused := true; end if;
  end;

  -- Supporting rejected issue refused
  begin
    perform public.submit_report(p_issue_id => v_id_rejected);
  exception when others then
    if sqlerrm like '%ERR_ISSUE_REJECTED%' then v_rejected_refused := true; end if;
  end;

  execute 'reset role';

  -- Citizen C supports with optional NULL urgency/people_affected (defaults to 2 and 1)
  perform set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_res_c from public.submit_report(p_issue_id => v_id_near);

  execute 'reset role';

  -- Citizen A (original reporter) self-support refused
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform public.submit_report(p_issue_id => v_id_near);
  exception when others then
    if sqlerrm like '%ERR_SELF_SUPPORT%' then v_self_refused := true; end if;
  end;

  execute 'reset role';

  select count(*) into v_issues_after from public.issues;
  select report_count, total_people_affected into v_pub_rec
  from public.issues_public where id = v_id_near;

  insert into _test_results (name, expected, actual, passed)
  values
    ('10. Support adds report & derives counts accurately', 'kind=support, cnt=3, sup=2, ppl=16', format('kind=%s, cnt=%s, sup=%s, ppl=%s, pub=(%s,%s)', v_res_c.kind, v_res_c.report_count, v_res_c.supporter_count, v_res_c.total_people_affected, v_pub_rec.report_count, v_pub_rec.total_people_affected), coalesce(v_res_b.kind = 'support' and v_res_b.report_count = 2 and v_res_b.supporter_count = 1 and v_res_c.kind = 'support' and v_res_c.report_count = 3 and v_res_c.supporter_count = 2 and v_res_c.total_people_affected = 16 and v_pub_rec.report_count = 3 and v_pub_rec.total_people_affected = 16, false)),
    ('11. Supporting existing issue does not create a second issue', format('issues=%s', v_issues_before), format('issues=%s', v_issues_after), v_issues_before = v_issues_after),
    ('12. Repeat support refused with ERR_ALREADY_SUPPORTED', 'true', v_dup_refused::text, v_dup_refused),
    ('13. Original reporter self-support refused with ERR_SELF_SUPPORT', 'true', v_self_refused::text, v_self_refused),
    ('14. Supporting resolved issue refused', 'true', v_resolved_refused::text, v_resolved_refused),
    ('15. Supporting rejected issue refused', 'true', v_rejected_refused::text, v_rejected_refused);
end $$;

-- Checks 16-17: Individual-category privacy masking & no sensitive coords/location names/PII exposed
do $$
declare
  v_city_id uuid;
  v_cat_indiv uuid;
  v_cit_a uuid := '11111111-1111-1111-1111-111111111111';
  v_id_indiv uuid := 'd0000000-0000-0000-0000-000000000001';
  v_row record;
  v_find_sig text;
  v_sub_sig text;
  v_no_pii_cols boolean;
begin
  select id into v_city_id from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_indiv from public.categories where slug = 'water-supply';

  insert into public.issues (id, city_id, category_id, title, location, location_name, locality, status, created_by)
  values (
    v_id_indiv,
    v_city_id,
    v_cat_indiv,
    'No tap water in morning',
    extensions.st_setsrid(extensions.st_makepoint(77.4101, 23.2601), 4326)::extensions.geography,
    'House 42, Lane 3, Shastri Nagar',
    'Shastri Nagar',
    'reported',
    v_cit_a
  );
  insert into public.reports (issue_id, user_id, kind) values (v_id_indiv, v_cit_a, 'original');

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_row
  from public.find_similar_issues(v_cat_indiv, 23.2600, 77.4100, 'No tap water in morning') f
  where f.issue_id = v_id_indiv;

  execute 'reset role';

  v_find_sig := lower(pg_get_function_result('public.find_similar_issues(uuid,double precision,double precision,text)'::regprocedure));
  v_sub_sig := lower(pg_get_function_result('public.submit_report(uuid,uuid,text,text,double precision,double precision,smallint,integer,jsonb)'::regprocedure));

  v_no_pii_cols := (
    position('latitude' in v_find_sig) = 0
    and position('longitude' in v_find_sig) = 0
    and position('created_by' in v_find_sig) = 0
    and position('user_id' in v_find_sig) = 0
    and position('email' in v_find_sig) = 0
    and position('full_name' in v_find_sig) = 0
    and position('created_by' in v_sub_sig) = 0
    and position('user_id' in v_sub_sig) = 0
    and position('latitude' in v_sub_sig) = 0
    and position('longitude' in v_sub_sig) = 0
  );

  insert into _test_results (name, expected, actual, passed)
  values
    ('16. Individual-category match masks distance, location_name & locality', 'indiv=true, dist=NULL, loc_name=NULL, locality=NULL', format('indiv=%s, dist=%s, loc_name=%s, locality=%s', coalesce(v_row.is_individual::text, 'NULL'), coalesce(v_row.distance_meters::text, 'NULL'), coalesce(v_row.location_name, 'NULL'), coalesce(v_row.locality, 'NULL')), coalesce(v_row.issue_id = v_id_indiv and v_row.is_individual and v_row.distance_meters is null and v_row.location_name is null and v_row.locality is null, false)),
    ('17. Return signatures omit coordinates, created_by, and PII columns', 'true', coalesce(v_no_pii_cols::text, 'NULL'), coalesce(v_no_pii_cols, false));
end $$;

-- Check 18: Anonymous and unauthenticated calls refused
do $$
declare
  v_cat_road uuid;
  v_anon_find_priv boolean;
  v_anon_sub_priv boolean;
  v_null_find_refused boolean := false;
  v_null_sub_refused boolean := false;
  v_is_anon_find_refused boolean := false;
  v_is_anon_sub_refused boolean := false;
begin
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  v_anon_find_priv := has_function_privilege('anon', 'public.find_similar_issues(uuid,double precision,double precision,text)', 'EXECUTE');
  v_anon_sub_priv := has_function_privilege('anon', 'public.submit_report(uuid,uuid,text,text,double precision,double precision,smallint,integer,jsonb)', 'EXECUTE');

  -- Authenticated role without sub claim
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role authenticated';

  begin
    perform * from public.find_similar_issues(v_cat_road, 23.2332, 77.4343, 'Pothole');
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_null_find_refused := true; end if;
  end;

  begin
    perform * from public.submit_report(p_category_id => v_cat_road, p_title => 'T', p_latitude => 23.2332, p_longitude => 77.4343, p_urgency => 2::smallint);
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_null_sub_refused := true; end if;
  end;

  execute 'reset role';

  -- Authenticated role with is_anonymous = true
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","is_anonymous":true}', true);
  execute 'set local role authenticated';

  begin
    perform * from public.find_similar_issues(v_cat_road, 23.2332, 77.4343, 'Pothole');
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_is_anon_find_refused := true; end if;
  end;

  begin
    perform * from public.submit_report(p_category_id => v_cat_road, p_title => 'T', p_latitude => 23.2332, p_longitude => 77.4343, p_urgency => 2::smallint);
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_is_anon_sub_refused := true; end if;
  end;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '18. Anonymous and unauthenticated calls refused on both RPCs',
    'priv=(f,f), null=(t,t), is_anon=(t,t)',
    format('priv=(%s,%s), null=(%s,%s), is_anon=(%s,%s)', v_anon_find_priv, v_anon_sub_priv, v_null_find_refused, v_null_sub_refused, v_is_anon_find_refused, v_is_anon_sub_refused),
    (not v_anon_find_priv and not v_anon_sub_priv and v_null_find_refused and v_null_sub_refused and v_is_anon_find_refused and v_is_anon_sub_refused)
  );
end $$;

-- Checks 19-20: Invalid media fails safely & transaction rollback leaves zero partial rows
do $$
declare
  v_cat_road uuid;
  v_id_near uuid := 'a0000000-0000-0000-0000-000000000001';
  v_cnt_before_i integer;
  v_cnt_before_r integer;
  v_cnt_before_m integer;
  v_cnt_before_h integer;
  v_cnt_after_i integer;
  v_cnt_after_r integer;
  v_cnt_after_m integer;
  v_cnt_after_h integer;
  v_bad_path boolean := false;
  v_missing_media boolean := false;
  v_big_media boolean := false;
  v_sup_bad_media boolean := false;
  v_valid_new_res record;
begin
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  select count(*) into v_cnt_before_i from public.issues;
  select count(*) into v_cnt_before_r from public.reports;
  select count(*) into v_cnt_before_m from public.media;
  select count(*) into v_cnt_before_h from public.status_history;

  -- Citizen D attempts failed submissions with invalid media in both Scenario 1 and Scenario 2
  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform * from public.submit_report(
      p_issue_id => null,
      p_category_id => v_cat_road,
      p_title => 'Rollback test path',
      p_latitude => 23.2332,
      p_longitude => 77.4343,
      p_urgency => 2::smallint,
      p_people_affected => 1,
      p_media => '[{"storage_path":"11111111-1111-1111-1111-111111111111/p4_valid.jpg"}]'::jsonb
    );
  exception when others then
    if sqlerrm like '%ERR_INVALID_MEDIA_PATH%' then v_bad_path := true; end if;
  end;

  begin
    perform * from public.submit_report(
      p_issue_id => null,
      p_category_id => v_cat_road,
      p_title => 'Rollback test missing',
      p_latitude => 23.2332,
      p_longitude => 77.4343,
      p_urgency => 2::smallint,
      p_people_affected => 1,
      p_media => '[{"storage_path":"44444444-4444-4444-4444-444444444444/nope.jpg"}]'::jsonb
    );
  exception when others then
    if sqlerrm like '%ERR_MEDIA_NOT_FOUND%' then v_missing_media := true; end if;
  end;

  begin
    perform * from public.submit_report(
      p_issue_id => v_id_near,
      p_media => '[{"storage_path":"44444444-4444-4444-4444-444444444444/nope.jpg"}]'::jsonb
    );
  exception when others then
    if sqlerrm like '%ERR_MEDIA_NOT_FOUND%' then v_sup_bad_media := true; end if;
  end;

  execute 'reset role';

  -- Citizen B attempts oversized media on new issue
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  begin
    perform * from public.submit_report(
      p_issue_id => null,
      p_category_id => v_cat_road,
      p_title => 'Rollback test big',
      p_latitude => 23.2332,
      p_longitude => 77.4343,
      p_urgency => 2::smallint,
      p_people_affected => 1,
      p_media => '[{"storage_path":"22222222-2222-2222-2222-222222222222/p4_big.jpg"}]'::jsonb
    );
  exception when others then
    if sqlerrm like '%ERR_IMAGE_TOO_LARGE%' then v_big_media := true; end if;
  end;

  execute 'reset role';

  select count(*) into v_cnt_after_i from public.issues;
  select count(*) into v_cnt_after_r from public.reports;
  select count(*) into v_cnt_after_m from public.media;
  select count(*) into v_cnt_after_h from public.status_history;

  -- Also verify Scenario 1 happy path creates issue + original report + media + status_history
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_valid_new_res from public.submit_report(
    p_issue_id => null,
    p_category_id => v_cat_road,
    p_title => 'Scenario 1 new issue via submit_report',
    p_description => 'Created through submit_report',
    p_latitude => 23.2332,
    p_longitude => 77.4343,
    p_urgency => 3::smallint,
    p_people_affected => 5,
    p_media => '[{"storage_path":"22222222-2222-2222-2222-222222222222/p4_valid_b.jpg"}]'::jsonb
  );

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values
    ('19. Invalid media references fail safely in both scenarios', 'all 4 refused & Scenario 1 valid ok', format('path=%s, miss=%s, big=%s, sup=%s, new_kind=%s', v_bad_path, v_missing_media, v_big_media, v_sup_bad_media, coalesce(v_valid_new_res.kind::text, 'NULL')), coalesce(v_bad_path and v_missing_media and v_big_media and v_sup_bad_media and v_valid_new_res.kind = 'original' and v_valid_new_res.report_count = 1 and v_valid_new_res.supporter_count = 0, false)),
    ('20. Validation failure leaves zero partial rows across all tables', format('(%s,%s,%s,%s)', v_cnt_before_i, v_cnt_before_r, v_cnt_before_m, v_cnt_before_h), format('(%s,%s,%s,%s)', v_cnt_after_i, v_cnt_after_r, v_cnt_after_m, v_cnt_after_h), (v_cnt_before_i = v_cnt_after_i and v_cnt_before_r = v_cnt_after_r and v_cnt_before_m = v_cnt_after_m and v_cnt_before_h = v_cnt_after_h));
end $$;

-- Check 21: Concurrent duplicate support safety (FOR UPDATE lock + unique constraint + exact report/people totals)
do $$
declare
  v_id_near uuid := 'a0000000-0000-0000-0000-000000000001';
  v_def text;
  v_has_for_update boolean;
  v_has_unique_constraint boolean;
  v_res_d record;
  v_dup_d_refused boolean := false;
  v_final_cnt integer;
  v_final_ppl integer;
begin
  v_def := lower(pg_get_functiondef('public.submit_report(uuid,uuid,text,text,double precision,double precision,smallint,integer,jsonb)'::regprocedure));
  v_has_for_update := position('for update' in v_def) > 0;

  select exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'reports'
      and c.contype = 'u'
  ) into v_has_unique_constraint;

  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select * into v_res_d
  from public.submit_report(p_issue_id => v_id_near, p_urgency => 1::smallint, p_people_affected => 25);

  begin
    perform * from public.submit_report(p_issue_id => v_id_near, p_urgency => 1::smallint, p_people_affected => 25);
  exception when others then
    if sqlerrm like '%ERR_ALREADY_SUPPORTED%' then v_dup_d_refused := true; end if;
  end;

  execute 'reset role';

  select count(*)::integer, coalesce(sum(people_affected), 0)::integer
  into v_final_cnt, v_final_ppl
  from public.reports
  where issue_id = v_id_near;

  insert into _test_results (name, expected, actual, passed)
  values (
    '21. Concurrent duplicate support guarded by FOR UPDATE + unique(issue_id, user_id)',
    'lock=true, uniq=true, dup_refused=true, cnt=4, ppl=41',
    format('lock=%s, uniq=%s, dup_refused=%s, cnt=%s, ppl=%s', v_has_for_update, v_has_unique_constraint, v_dup_d_refused, v_final_cnt, v_final_ppl),
    coalesce(v_has_for_update and v_has_unique_constraint and v_dup_d_refused and v_final_cnt = 4 and v_final_ppl = 41 and v_res_d.report_count = 4 and v_res_d.total_people_affected = 41, false)
  );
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
