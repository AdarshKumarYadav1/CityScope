-- ============================================================================
-- Phase 6 Database Verification: Category-Wise Heatmap & Hotspot Detection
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
  v_admin uuid := '61000000-0000-0000-0000-000000000001';
  v_cit_a uuid := '62000000-0000-0000-0000-000000000001';
  v_cit_b uuid := '62000000-0000-0000-0000-000000000002';
  v_cit_disabled uuid := '62000000-0000-0000-0000-000000000003';
  v_auth_roads uuid := '63000000-0000-0000-0000-000000000001';

  v_city_bhopal uuid;
  v_city_kolkata uuid := '00000000-0000-0000-0000-000000000062'; -- UTM Zone 45N (different from Bhopal 43N)
  v_city_empty uuid := '00000000-0000-0000-0000-000000000063';

  v_dept_roads uuid := '00000000-0000-0000-0001-000000000001';
  v_cat_road uuid;
  v_cat_garbage uuid;
  v_cat_water uuid; -- is_individual = true
  v_cat_parks uuid; -- unused in fixtures (empty category check)

  -- Bhopal Road Cluster A (3 points within ~120m of each other -> forms hotspot)
  v_bh_r1 uuid := 'f6000000-0000-0000-0000-000000000001';
  v_bh_r2 uuid := 'f6000000-0000-0000-0000-000000000002';
  v_bh_r3 uuid := 'f6000000-0000-0000-0000-000000000003';
  -- 4th road issue ~480m away from Cluster A (> 300m distance_meters -> excluded from Cluster A)
  v_bh_r_far uuid := 'f6000000-0000-0000-0000-000000000004';
  -- Isolated 2-point Garbage pair in Bhopal (~60m apart, < min_points=3 -> no hotspot)
  v_bh_g1 uuid := 'f6000000-0000-0000-0000-000000000005';
  v_bh_g2 uuid := 'f6000000-0000-0000-0000-000000000006';
  -- Rejected road issue inside Cluster A (excluded for citizens, included for admin when selected)
  v_bh_r_rej uuid := 'f6000000-0000-0000-0000-000000000007';
  -- Individual-category cluster (3 Water Supply issues ~80m apart inside Arera Colony)
  v_bh_w1 uuid := 'f6000000-0000-0000-0000-000000000008';
  v_bh_w2 uuid := 'f6000000-0000-0000-0000-000000000009';
  v_bh_w3 uuid := 'f6000000-0000-0000-0000-000000000010';
  -- Kolkata cluster (3 points ~100m apart in UTM Zone 45N)
  v_kol_1 uuid := 'f6000000-0000-0000-0000-000000000011';
  v_kol_2 uuid := 'f6000000-0000-0000-0000-000000000012';
  v_kol_3 uuid := 'f6000000-0000-0000-0000-000000000013';

  v_sup_user uuid;
  v_idx integer;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';
  select id into v_cat_garbage from public.categories where slug = 'garbage-sanitation';
  select id into v_cat_water from public.categories where slug = 'water-supply';
  select id into v_cat_parks from public.categories where slug = 'parks-public-spaces';

  insert into public.cities (id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east, is_active)
  values
    (
      v_city_kolkata, 'Kolkata', 'कोलकाता',
      extensions.st_setsrid(extensions.st_makepoint(88.3639, 22.5726), 4326)::extensions.geography,
      22.45, 88.25, 22.68, 88.48, true
    ),
    (
      v_city_empty, 'Emptyville', 'खाली नगर',
      extensions.st_setsrid(extensions.st_makepoint(78.0000, 24.0000), 4326)::extensions.geography,
      23.90, 77.90, 24.10, 78.10, true
    )
  on conflict (id) do nothing;

  insert into auth.users (id, email)
  values
    (v_admin, 'p6_admin@test.local'),
    (v_cit_a, 'p6_cita@test.local'),
    (v_cit_b, 'p6_citb@test.local'),
    (v_cit_disabled, 'p6_citdis@test.local'),
    (v_auth_roads, 'p6_auth_roads@test.local')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin', full_name = 'Phase6 Admin' where id = v_admin;
  update public.profiles set role = 'citizen', is_active = false, full_name = 'Disabled Citizen' where id = v_cit_disabled;
  update public.profiles set role = 'authority', full_name = 'Bhopal Roads Auth' where id = v_auth_roads;

  insert into public.authority_assignments (user_id, department_id, city_id, can_verify, can_resolve, can_reject, is_active, created_by)
  values (v_auth_roads, v_dept_roads, v_city_bhopal, true, true, false, true, v_admin)
  on conflict (user_id, department_id, city_id) do nothing;

  -- Insert test issues
  insert into public.issues (id, city_id, category_id, department_id, title, location, location_name, locality, status, severity_override, created_by, created_at)
  values
    -- Bhopal Road Cluster A (MP Nagar: ~0m, ~80m, ~110m)
    (v_bh_r1, v_city_bhopal, v_cat_road, v_dept_roads, 'Pothole A1', extensions.st_setsrid(extensions.st_makepoint(77.43430, 23.23320), 4326)::extensions.geography, 'Zone 1 Main', 'MP Nagar', 'reported', 5, v_cit_a, now() - interval '15 days'),
    (v_bh_r2, v_city_bhopal, v_cat_road, v_dept_roads, 'Pothole A2', extensions.st_setsrid(extensions.st_makepoint(77.43490, 23.23360), 4326)::extensions.geography, 'Zone 1 Cross', 'MP Nagar', 'in_progress', 4, v_cit_a, now() - interval '5 days'),
    (v_bh_r3, v_city_bhopal, v_cat_road, v_dept_roads, 'Pothole A3', extensions.st_setsrid(extensions.st_makepoint(77.43390, 23.23390), 4326)::extensions.geography, 'Zone 1 Side', 'MP Nagar', 'verified', 3, v_cit_b, now() - interval '2 days'),
    -- Bhopal Road Far (~480m north of Cluster A)
    (v_bh_r_far, v_city_bhopal, v_cat_road, v_dept_roads, 'Far Pothole', extensions.st_setsrid(extensions.st_makepoint(77.43430, 23.23760), 4326)::extensions.geography, 'Chetak Bridge', 'Chetak Bridge', 'resolved', 3, v_cit_a, now() - interval '10 days'),
    -- Bhopal Garbage Pair (~60m apart, < min_points=3)
    (v_bh_g1, v_city_bhopal, v_cat_garbage, null, 'Garbage 1', extensions.st_setsrid(extensions.st_makepoint(77.40100, 23.26100), 4326)::extensions.geography, 'Old City 1', 'Peer Gate', 'reported', 3, v_cit_a, now() - interval '3 days'),
    (v_bh_g2, v_city_bhopal, v_cat_garbage, null, 'Garbage 2', extensions.st_setsrid(extensions.st_makepoint(77.40140, 23.26140), 4326)::extensions.geography, 'Old City 2', 'Peer Gate', 'assigned', 3, v_cit_b, now() - interval '1 day'),
    -- Rejected issue inside Cluster A
    (v_bh_r_rej, v_city_bhopal, v_cat_road, v_dept_roads, 'Rejected Spam', extensions.st_setsrid(extensions.st_makepoint(77.43440, 23.23330), 4326)::extensions.geography, 'Zone 1 Spam', 'MP Nagar', 'rejected', 1, v_cit_a, now() - interval '1 day'),
    -- Individual-category cluster (3 Water Supply leaks ~70m apart at exact private house coords)
    (v_bh_w1, v_city_bhopal, v_cat_water, null, 'House Water 1', extensions.st_setsrid(extensions.st_makepoint(77.43456, 23.21456), 4326)::extensions.geography, 'House 12, Lane 1', 'Arera Colony', 'reported', 4, v_cit_a, now() - interval '4 days'),
    (v_bh_w2, v_city_bhopal, v_cat_water, null, 'House Water 2', extensions.st_setsrid(extensions.st_makepoint(77.43486, 23.21486), 4326)::extensions.geography, 'House 18, Lane 1', 'Arera Colony', 'reported', 4, v_cit_b, now() - interval '3 days'),
    (v_bh_w3, v_city_bhopal, v_cat_water, null, 'House Water 3', extensions.st_setsrid(extensions.st_makepoint(77.43516, 23.21516), 4326)::extensions.geography, 'House 24, Lane 1', 'Arera Colony', 'verified', 4, v_cit_a, now() - interval '2 days'),
    -- Kolkata Cluster (3 points ~100m apart in UTM Zone 45N)
    (v_kol_1, v_city_kolkata, v_cat_road, v_dept_roads, 'Kolkata Road 1', extensions.st_setsrid(extensions.st_makepoint(88.36390, 22.57260), 4326)::extensions.geography, 'Park St 1', 'Park Street', 'reported', 4, v_cit_a, now() - interval '6 days'),
    (v_kol_2, v_city_kolkata, v_cat_road, v_dept_roads, 'Kolkata Road 2', extensions.st_setsrid(extensions.st_makepoint(88.36440, 22.57300), 4326)::extensions.geography, 'Park St 2', 'Park Street', 'reported', 4, v_cit_b, now() - interval '5 days'),
    (v_kol_3, v_city_kolkata, v_cat_road, v_dept_roads, 'Kolkata Road 3', extensions.st_setsrid(extensions.st_makepoint(88.36480, 22.57330), 4326)::extensions.geography, 'Park St 3', 'Park Street', 'assigned', 4, v_cit_a, now() - interval '4 days');

  -- Original reports
  insert into public.reports (issue_id, user_id, kind, description, urgency, people_affected)
  values
    (v_bh_r1, v_cit_a, 'original', 'Main road pothole', 3, 50),
    (v_bh_r2, v_cit_a, 'original', 'Crossroad pothole', 3, 25),
    (v_bh_r3, v_cit_b, 'original', 'Side lane pothole', 2, 10),
    (v_bh_r_far, v_cit_a, 'original', 'Bridge patch fixed', 2, 10),
    (v_bh_g1, v_cit_a, 'original', 'Overflowing bin', 2, 25),
    (v_bh_g2, v_cit_b, 'original', 'Dumped debris', 2, 10),
    (v_bh_r_rej, v_cit_a, 'original', 'Fake report', 1, 1),
    (v_bh_w1, v_cit_a, 'original', 'No water', 3, 5),
    (v_bh_w2, v_cit_b, 'original', 'Low pressure', 3, 5),
    (v_bh_w3, v_cit_a, 'original', 'Pipe leak', 3, 5),
    (v_kol_1, v_cit_a, 'original', 'Tram track crater', 3, 50),
    (v_kol_2, v_cit_b, 'original', 'Waterlogged road', 3, 25),
    (v_kol_3, v_cit_a, 'original', 'Broken curb', 2, 10);

  -- Add 25 synthetic support reports to v_bh_r1 (> priority_caps.reports = 20) to verify duplicate suppression & weight cap
  for v_idx in 1..25 loop
    v_sup_user := ('64000000-0000-0000-0000-' || lpad(v_idx::text, 12, '0'))::uuid;
    insert into auth.users (id, email)
    values (v_sup_user, format('p6_sup_%s@test.local', v_idx))
    on conflict (id) do nothing;

    insert into public.reports (issue_id, user_id, kind, urgency, people_affected)
    values (v_bh_r1, v_sup_user, 'support', 3, 1);
  end loop;

  -- Add 2 support reports to v_bh_r2 so Cluster A total_supporters = 25 + 2 = 27
  insert into public.reports (issue_id, user_id, kind, urgency, people_affected)
  values
    (v_bh_r2, v_cit_b, 'support', 3, 10),
    (v_bh_r2, '64000000-0000-0000-0000-000000000001'::uuid, 'support', 2, 5);
end $$;

-- Check 1: Heatmap returns distinct points for existing issues & suppresses duplicate support points
do $$
declare
  v_city_bhopal uuid;
  v_cat_road uuid;
  v_pts_count integer;
  v_r1_point record;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_pts_count
  from public.get_heatmap(v_city_bhopal, v_cat_road, array['reported','verified','assigned','in_progress','resolved']::public.issue_status[]);

  select * into v_r1_point
  from public.get_heatmap(v_city_bhopal, v_cat_road, array['reported']::public.issue_status[])
  where abs(latitude - 23.23320) < 0.00005 and abs(longitude - 77.43430) < 0.00005;

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '1. Heatmap returns distinct issue points and does not duplicate support reports',
    'pts=4, r1_issues=1, r1_reports=26',
    format('pts=%s, r1_issues=%s, r1_reports=%s', v_pts_count, coalesce(v_r1_point.issue_count::text, 'NULL'), coalesce(v_r1_point.report_count::text, 'NULL')),
    coalesce(v_pts_count = 4 and v_r1_point.issue_count = 1 and v_r1_point.report_count = 26, false)
  );
end $$;

-- Check 2: Category, city, and multi-status filtering work accurately (and citizen cannot view rejected)
do $$
declare
  v_city_bhopal uuid;
  v_city_kolkata uuid := '00000000-0000-0000-0000-000000000062';
  v_cat_garbage uuid;
  v_cat_road uuid;
  v_garb_cnt integer;
  v_kol_cnt integer;
  v_multi_cnt integer;
  v_cit_rej_cnt integer;
  v_adm_rej_cnt integer;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_garbage from public.categories where slug = 'garbage-sanitation';
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_garb_cnt from public.get_heatmap(v_city_bhopal, v_cat_garbage, null);
  select count(*) into v_kol_cnt from public.get_heatmap(v_city_kolkata, null, null);
  select count(*) into v_multi_cnt from public.get_heatmap(v_city_bhopal, v_cat_road, array['reported','in_progress']::public.issue_status[]);
  select count(*) into v_cit_rej_cnt from public.get_heatmap(v_city_bhopal, v_cat_road, array['rejected']::public.issue_status[]);

  execute 'reset role';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_adm_rej_cnt from public.get_heatmap(v_city_bhopal, v_cat_road, array['rejected']::public.issue_status[]);
  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '2. Category, city, multi-status & rejected filtering behave properly',
    'garb=2, kol=3, multi=2, cit_rej=0, adm_rej=1',
    format('garb=%s, kol=%s, multi=%s, cit_rej=%s, adm_rej=%s', v_garb_cnt, v_kol_cnt, v_multi_cnt, v_cit_rej_cnt, v_adm_rej_cnt),
    (v_garb_cnt = 2 and v_kol_cnt = 3 and v_multi_cnt = 2 and v_cit_rej_cnt = 0 and v_adm_rej_cnt = 1)
  );
end $$;

-- Check 3: Heatmap weights respect priority_caps.reports cap
do $$
declare
  v_city_bhopal uuid;
  v_cat_road uuid;
  v_w_cap20 double precision;
  v_w_cap5 double precision;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  -- Pothole A1 has 26 reports (> cap 20); weight must be capped <= 1.0
  select weight into v_w_cap20
  from public.get_heatmap(v_city_bhopal, v_cat_road, array['reported']::public.issue_status[])
  where abs(latitude - 23.23320) < 0.00005 and abs(longitude - 77.43430) < 0.00005;

  -- Pothole A2 has 3 reports (< cap 20)
  select weight into v_w_cap5
  from public.get_heatmap(v_city_bhopal, v_cat_road, array['in_progress']::public.issue_status[]);

  execute 'reset role';

  update public.settings set value = '{"reports": 5, "people_affected": 100, "days_pending": 30}'::jsonb where key = 'priority_caps';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  declare
    v_w_r2_cap5 double precision;
    v_w_r1_cap5 double precision;
  begin
    select weight into v_w_r2_cap5
    from public.get_heatmap(v_city_bhopal, v_cat_road, array['in_progress']::public.issue_status[]);

    select weight into v_w_r1_cap5
    from public.get_heatmap(v_city_bhopal, v_cat_road, array['reported']::public.issue_status[])
    where abs(latitude - 23.23320) < 0.00005 and abs(longitude - 77.43430) < 0.00005;

    execute 'reset role';

    -- Restore original priority_caps
    update public.settings set value = '{"reports": 20, "people_affected": 100, "days_pending": 30}'::jsonb where key = 'priority_caps';

    insert into _test_results (name, expected, actual, passed)
    values (
      '3. Heatmap weights respect priority_caps.reports and clamp cleanly <= 1.0',
      'r1_cap20=r1_cap5<=1.0, r2_cap5>r2_cap20',
      format('r1_20=%s, r1_5=%s, r2_20=%s, r2_5=%s', v_w_cap20, v_w_r1_cap5, v_w_cap5, v_w_r2_cap5),
      coalesce(v_w_cap20 > 0 and v_w_cap20 <= 1.0 and v_w_cap20 = v_w_r1_cap5 and v_w_r2_cap5 > v_w_cap5 and v_w_r2_cap5 <= 1.0, false)
    );
  end;
end $$;

-- Check 4: Hotspots require min_points=3, respect distance_meters=300, aggregate accurately & support multi-city UTM
do $$
declare
  v_city_bhopal uuid;
  v_city_kolkata uuid := '00000000-0000-0000-0000-000000000062';
  v_cat_road uuid;
  v_cat_garbage uuid;
  v_hs_road record;
  v_hs_road_with_far record;
  v_garb_hs_cnt integer;
  v_kol_hs record;
  v_all_hs_cnt integer;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_road from public.categories where slug = 'roads-potholes';
  select id into v_cat_garbage from public.categories where slug = 'garbage-sanitation';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  -- Bhopal Roads (open): 3 points in Cluster A cluster
  select * into v_hs_road
  from public.get_hotspots(v_city_bhopal, v_cat_road, array['reported','verified','assigned','in_progress']::public.issue_status[]);

  -- Bhopal Roads (all non-rejected, including resolved v_bh_r_far ~480m away): far point (>300m) must remain excluded
  select * into v_hs_road_with_far
  from public.get_hotspots(v_city_bhopal, v_cat_road, array['reported','verified','assigned','in_progress','resolved']::public.issue_status[]);

  -- Bhopal Garbage: 2 points (< min_points=3) -> 0 hotspots
  select count(*) into v_garb_hs_cnt
  from public.get_hotspots(v_city_bhopal, v_cat_garbage, null);

  -- Kolkata (UTM Zone 45N): 3 points cluster cleanly
  select * into v_kol_hs
  from public.get_hotspots(v_city_kolkata, v_cat_road, null);

  -- All cities (p_city_id = null): returns hotspots from both Bhopal & Kolkata with unique cluster_ids
  select count(*) into v_all_hs_cnt
  from public.get_hotspots(null, v_cat_road, array['reported','verified','assigned','in_progress']::public.issue_status[]);

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '4. Hotspots enforce min_points=3, metric distance=300m, aggregates & multi-city UTM',
    'bh_cnt=3, bh_rep=30, bh_sup=27, garb_cnt=0, kol_cnt=3, all_cnt=2',
    format(
      'bh_cnt=%s, bh_rep=%s, bh_sup=%s, bh_loc=%s, garb=%s, kol_cnt=%s, all=%s',
      coalesce(v_hs_road.issue_count::text, 'NULL'),
      coalesce(v_hs_road.total_reports::text, 'NULL'),
      coalesce(v_hs_road.total_supporters::text, 'NULL'),
      coalesce(v_hs_road.locality, 'NULL'),
      v_garb_hs_cnt,
      coalesce(v_kol_hs.issue_count::text, 'NULL'),
      v_all_hs_cnt
    ),
    coalesce(
      v_hs_road.issue_count = 3
      and v_hs_road_with_far.issue_count = 3
      and v_hs_road.total_reports = 30
      and v_hs_road.total_supporters = 27
      and v_hs_road.dominant_category_id = v_cat_road
      and v_hs_road.locality = 'MP Nagar'
      and v_hs_road.max_priority_score > 0
      and v_garb_hs_cnt = 0
      and v_kol_hs.issue_count = 3
      and v_all_hs_cnt = 2,
      false
    )
  );
end $$;

-- Check 5: Admin gets exact coords; citizen gets blurred individual coords & masked hotspot centroids/locality
do $$
declare
  v_city_bhopal uuid;
  v_cat_water uuid;
  v_adm_hm record;
  v_cit_hm record;
  v_adm_hs record;
  v_cit_hs record;
begin
  select id into v_city_bhopal from public.cities where name_en = 'Bhopal' limit 1;
  select id into v_cat_water from public.categories where slug = 'water-supply';

  -- Admin exact coords on individual category
  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) as cnt, min(latitude) as min_lat, bool_or(is_blurred) as any_blur
  into v_adm_hm
  from public.get_heatmap(v_city_bhopal, v_cat_water, null);

  select * into v_adm_hs
  from public.get_hotspots(v_city_bhopal, v_cat_water, null);

  execute 'reset role';

  -- Citizen blurred coords (2 decimals: 23.21, 77.43 -> all 3 collapse to 1 cell) & masked hotspot centroid/locality
  perform set_config('request.jwt.claims', '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) as cnt, min(latitude) as min_lat, min(longitude) as min_lon, bool_and(is_blurred) as all_blur
  into v_cit_hm
  from public.get_heatmap(v_city_bhopal, v_cat_water, null);

  select * into v_cit_hs
  from public.get_hotspots(v_city_bhopal, v_cat_water, null);

  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '5. Admin sees exact individual coords; citizen gets blurred heatmap & masked hotspot centroid/locality',
    'adm_cnt=3, adm_blur=f, adm_hs_loc=Arera Colony; cit_cnt=1, cit_lat=23.21, cit_hs_lat=23.21, cit_hs_loc=NULL',
    format(
      'adm=(cnt=%s, blur=%s, hs_lat=%s, hs_loc=%s); cit=(cnt=%s, lat=%s, lon=%s, blur=%s, hs_lat=%s, hs_loc=%s)',
      v_adm_hm.cnt, v_adm_hm.any_blur, round(v_adm_hs.centroid_latitude::numeric, 4), coalesce(v_adm_hs.locality, 'NULL'),
      v_cit_hm.cnt, v_cit_hm.min_lat, v_cit_hm.min_lon, v_cit_hm.all_blur, v_cit_hs.centroid_latitude, coalesce(v_cit_hs.locality, 'NULL')
    ),
    coalesce(
      v_adm_hm.cnt = 3
      and not v_adm_hm.any_blur
      and v_adm_hs.locality = 'Arera Colony'
      and v_adm_hs.centroid_latitude <> 23.21
      and v_cit_hm.cnt = 1
      and v_cit_hm.min_lat = 23.21
      and v_cit_hm.min_lon = 77.43
      and v_cit_hm.all_blur
      and v_cit_hs.centroid_latitude = 23.21
      and v_cit_hs.centroid_longitude = 77.43
      and v_cit_hs.locality is null,
      false
    )
  );
end $$;

-- Check 6: Anonymous, unauthenticated & disabled accounts blocked + zero PII columns in RPC signatures
do $$
declare
  v_anon_hm_priv boolean;
  v_anon_hs_priv boolean;
  v_null_hm_refused boolean := false;
  v_is_anon_hs_refused boolean := false;
  v_disabled_hm_refused boolean := false;
  v_hm_sig text;
  v_hs_sig text;
  v_no_pii boolean;
begin
  v_anon_hm_priv := has_function_privilege('anon', 'public.get_heatmap(uuid,uuid,public.issue_status[])', 'EXECUTE');
  v_anon_hs_priv := has_function_privilege('anon', 'public.get_hotspots(uuid,uuid,public.issue_status[])', 'EXECUTE');

  -- Missing sub claim
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role authenticated';
  begin
    perform * from public.get_heatmap(null, null, null);
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_null_hm_refused := true; end if;
  end;
  execute 'reset role';

  -- Anonymous JWT
  perform set_config('request.jwt.claims', '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
  execute 'set local role authenticated';
  begin
    perform * from public.get_hotspots(null, null, null);
  exception when others then
    if sqlerrm like '%ERR_UNAUTHENTICATED%' then v_is_anon_hs_refused := true; end if;
  end;
  execute 'reset role';

  -- Disabled profile
  perform set_config('request.jwt.claims', '{"sub":"62000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    perform * from public.get_heatmap(null, null, null);
  exception when others then
    if sqlerrm like '%ERR_ACCOUNT_DISABLED%' then v_disabled_hm_refused := true; end if;
  end;
  execute 'reset role';

  v_hm_sig := lower(pg_get_function_result('public.get_heatmap(uuid,uuid,public.issue_status[])'::regprocedure));
  v_hs_sig := lower(pg_get_function_result('public.get_hotspots(uuid,uuid,public.issue_status[])'::regprocedure));

  v_no_pii := (
    position('created_by' in v_hm_sig) = 0
    and position('user_id' in v_hm_sig) = 0
    and position('email' in v_hm_sig) = 0
    and position('phone' in v_hm_sig) = 0
    and position('full_name' in v_hm_sig) = 0
    and position('created_by' in v_hs_sig) = 0
    and position('user_id' in v_hs_sig) = 0
    and position('email' in v_hs_sig) = 0
    and position('phone' in v_hs_sig) = 0
    and position('full_name' in v_hs_sig) = 0
  );

  insert into _test_results (name, expected, actual, passed)
  values (
    '6. Anonymous/disabled accounts refused & RPC signatures expose zero PII',
    'anon=(f,f), null=t, is_anon=t, dis=t, no_pii=t',
    format('anon=(%s,%s), null=%s, is_anon=%s, dis=%s, no_pii=%s', v_anon_hm_priv, v_anon_hs_priv, v_null_hm_refused, v_is_anon_hs_refused, v_disabled_hm_refused, v_no_pii),
    (not v_anon_hm_priv and not v_anon_hs_priv and v_null_hm_refused and v_is_anon_hs_refused and v_disabled_hm_refused and v_no_pii)
  );
end $$;

-- Check 7: Empty dataset & unknown/invalid filter UUIDs return safe 0-row results; missing settings fail loudly
do $$
declare
  v_city_empty uuid := '00000000-0000-0000-0000-000000000063';
  v_cat_parks uuid;
  v_empty_hm integer;
  v_empty_hs integer;
  v_unk_city_hm integer;
  v_unk_cat_hs integer;
  v_empty_cat_hm integer;
  v_missing_setting_err boolean := false;
begin
  select id into v_cat_parks from public.categories where slug = 'parks-public-spaces';

  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';

  select count(*) into v_empty_hm from public.get_heatmap(v_city_empty, null, null);
  select count(*) into v_empty_hs from public.get_hotspots(v_city_empty, null, null);
  select count(*) into v_unk_city_hm from public.get_heatmap('99999999-9999-9999-9999-999999999999'::uuid, null, null);
  select count(*) into v_unk_cat_hs from public.get_hotspots(null, '99999999-9999-9999-9999-999999999999'::uuid, null);
  select count(*) into v_empty_cat_hm from public.get_heatmap(null, v_cat_parks, null);

  execute 'reset role';

  delete from public.settings where key = 'hotspot_cluster';
  perform set_config('request.jwt.claims', '{"sub":"61000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    perform * from public.get_hotspots(null, null, null);
  exception when others then
    if sqlerrm like '%ERR_SETTINGS_MISSING%' then v_missing_setting_err := true; end if;
  end;
  execute 'reset role';

  insert into _test_results (name, expected, actual, passed)
  values (
    '7. Empty cities/categories & unknown UUID filters return 0 rows safely; missing settings fail loudly',
    '0,0,0,0,0, missing=t',
    format('%s,%s,%s,%s,%s, missing=%s', v_empty_hm, v_empty_hs, v_unk_city_hm, v_unk_cat_hs, v_empty_cat_hm, v_missing_setting_err),
    (v_empty_hm = 0 and v_empty_hs = 0 and v_unk_city_hm = 0 and v_unk_cat_hs = 0 and v_empty_cat_hm = 0 and v_missing_setting_err)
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
