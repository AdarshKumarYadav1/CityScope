-- Phase 6: Category-Wise Heatmap & Geographic Hotspot Detection (PostGIS ST_ClusterDBSCAN)
-- Preserves all Phase 1-5 tables, policies, priority scoring, and individual-category privacy.

-- 1. Dynamic metric UTM SRID helper (supports any city worldwide, Northern & Southern hemispheres)
create or replace function public.utm_srid_for_point(
  p_latitude double precision,
  p_longitude double precision
)
returns integer
language sql
immutable
set search_path = ''
as $$
  select
    (case when p_latitude >= 0 then 32600 else 32700 end)
    + least(60, greatest(1, floor((p_longitude + 180.0) / 6.0)::integer + 1));
$$;

revoke all on function public.utm_srid_for_point(double precision, double precision) from public, anon;
grant execute on function public.utm_srid_for_point(double precision, double precision) to authenticated;

-- 2. Category-wise & Priority-weighted Heatmap RPC
create or replace function public.get_heatmap(
  p_city_id uuid default null,
  p_category_id uuid default null,
  p_statuses public.issue_status[] default null
)
returns table (
  latitude double precision,
  longitude double precision,
  weight double precision,
  category_id uuid,
  issue_count integer,
  report_count integer,
  avg_priority_score double precision,
  is_blurred boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_is_active boolean;
  v_is_admin boolean;
  v_is_authority boolean;
  v_reports_cap double precision;
  v_blur_decimals integer;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
  v_has_status_filter boolean;
begin
  -- 1. Strict authentication & active profile enforcement
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active
  into v_is_active
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  v_is_admin := public.is_admin();
  v_is_authority := public.is_authority();

  -- 2. Load required configuration from settings (fail loudly if missing)
  select (s.value ->> 'reports')::double precision
  into v_reports_cap
  from public.settings s
  where s.key = 'priority_caps';

  select (s.value #>> '{}')::integer
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';

  if v_reports_cap is null or v_reports_cap <= 0
     or v_blur_decimals is null or v_blur_decimals < 0
     or v_weights is null
     or v_caps is null
     or v_levels is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));
  v_has_status_filter := p_statuses is not null and coalesce(cardinality(p_statuses), 0) > 0;

  -- 3. Aggregate distinct issues (never duplicating points per support report)
  --    with privacy-preserving coordinates and capped priority-weighted intensity
  return query
  with base as (
    select
      i.id,
      i.city_id,
      i.category_id,
      i.status,
      i.created_at,
      i.due_at,
      i.created_by,
      i.location,
      coalesce(i.severity_override, c.default_severity)::integer as eff_severity,
      c.is_individual as cat_is_individual,
      (
        not c.is_individual
        or v_is_admin
        or (v_is_authority and public.authority_can_access_issue(i.id))
      ) as can_view_exact,
      extensions.st_y(i.location::extensions.geometry)::double precision as raw_lat,
      extensions.st_x(i.location::extensions.geometry)::double precision as raw_lon
    from public.issues i
    join public.categories c on c.id = i.category_id
    where c.is_active = true
      and i.location is not null
      and (p_city_id is null or i.city_id = p_city_id)
      and (p_category_id is null or i.category_id = p_category_id)
      and (not v_has_status_filter or i.status = any(p_statuses))
      and (v_is_admin or i.status <> 'rejected'::public.issue_status)
  ),
  agg as (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as agg_report_count,
      count(*) filter (where r.kind = 'support' and r.user_id <> b.created_by)::integer as agg_supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as agg_people,
      coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::integer as agg_orig_urgency
    from public.reports r
    join base b on b.id = r.issue_id
    group by r.issue_id
  ),
  rec as (
    select
      b.id as rec_issue_id,
      (
        select count(*)::integer
        from public.issues o
        where o.id <> b.id
          and o.city_id = b.city_id
          and o.category_id = b.category_id
          and o.status <> 'rejected'::public.issue_status
          and extensions.st_dwithin(o.location, b.location, v_rec_radius)
      ) as recurrence_cnt
    from base b
  ),
  weighted as (
    select
      case
        when b.can_view_exact then b.raw_lat
        else round(b.raw_lat::numeric, v_blur_decimals)::double precision
      end as out_lat,
      case
        when b.can_view_exact then b.raw_lon
        else round(b.raw_lon::numeric, v_blur_decimals)::double precision
      end as out_lon,
      b.category_id as out_category_id,
      (not b.can_view_exact) as point_blurred,
      coalesce(agg.agg_report_count, 1)::integer as rep_cnt,
      p.priority_score as prio_score,
      least(
        1.0::double precision,
        greatest(
          0.05::double precision,
          (0.60 * (coalesce(p.priority_score, 0.0) / 100.0))
          + (0.40 * least(1.0::double precision, coalesce(agg.agg_report_count, 1)::double precision / v_reports_cap))
        )
      ) as issue_weight
    from base b
    left join agg on agg.agg_issue_id = b.id
    left join rec on rec.rec_issue_id = b.id
    cross join lateral public.compute_priority_details(
      b.status,
      b.created_at,
      b.due_at,
      coalesce(agg.agg_orig_urgency, 2),
      b.eff_severity,
      greatest(1, coalesce(agg.agg_people, 1)),
      coalesce(agg.agg_supporter_count, 0),
      coalesce(rec.recurrence_cnt, 0),
      v_weights,
      v_caps,
      v_levels
    ) p
  )
  select
    w.out_lat as latitude,
    w.out_lon as longitude,
    round(least(1.0::double precision, sum(w.issue_weight))::numeric, 4)::double precision as weight,
    w.out_category_id as category_id,
    count(*)::integer as issue_count,
    sum(w.rep_cnt)::integer as report_count,
    round(avg(w.prio_score)::numeric, 1)::double precision as avg_priority_score,
    bool_or(w.point_blurred) as is_blurred
  from weighted w
  group by w.out_lat, w.out_lon, w.out_category_id
  order by weight desc, issue_count desc, report_count desc;
end;
$$;

revoke all on function public.get_heatmap(uuid, uuid, public.issue_status[]) from public, anon;
grant execute on function public.get_heatmap(uuid, uuid, public.issue_status[]) to authenticated;

-- 3. Metric Spatial Clustering Hotspot Detection RPC (PostGIS ST_ClusterDBSCAN)
create or replace function public.get_hotspots(
  p_city_id uuid default null,
  p_category_id uuid default null,
  p_statuses public.issue_status[] default null
)
returns table (
  cluster_id integer,
  city_id uuid,
  centroid_latitude double precision,
  centroid_longitude double precision,
  issue_count integer,
  total_reports integer,
  total_supporters integer,
  total_people_affected integer,
  dominant_category_id uuid,
  locality text,
  avg_priority_score double precision,
  max_priority_score double precision,
  max_priority_level text,
  radius_meters double precision,
  has_individual boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_is_active boolean;
  v_is_admin boolean;
  v_is_authority boolean;
  v_distance_meters double precision;
  v_min_points integer;
  v_blur_decimals integer;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
  v_lvl_crit double precision;
  v_lvl_high double precision;
  v_lvl_med double precision;
  v_has_status_filter boolean;
  v_city record;
  v_row record;
  v_utm_srid integer;
  v_cluster_seq integer := 0;
begin
  -- 1. Strict authentication & active profile enforcement
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active
  into v_is_active
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  v_is_admin := public.is_admin();
  v_is_authority := public.is_authority();

  -- 2. Load clustering, privacy & priority settings (fail loudly if missing)
  select
    (s.value ->> 'distance_meters')::double precision,
    (s.value ->> 'min_points')::integer
  into v_distance_meters, v_min_points
  from public.settings s
  where s.key = 'hotspot_cluster';

  select (s.value #>> '{}')::integer
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';

  if v_distance_meters is null or v_distance_meters <= 0
     or v_min_points is null or v_min_points < 2
     or v_blur_decimals is null or v_blur_decimals < 0
     or v_weights is null
     or v_caps is null
     or v_levels is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));
  v_lvl_crit := coalesce((v_levels ->> 'critical')::double precision, 75.0);
  v_lvl_high := coalesce((v_levels ->> 'high')::double precision, 50.0);
  v_lvl_med := coalesce((v_levels ->> 'medium')::double precision, 30.0);
  v_has_status_filter := p_statuses is not null and coalesce(cardinality(p_statuses), 0) > 0;

  -- 3. Cluster per city using each city's own dynamic UTM metric SRID
  for v_city in
    select
      c.id,
      coalesce(
        extensions.st_y(c.center::extensions.geometry)::double precision,
        (c.bounds_south + c.bounds_north) / 2.0,
        0.0
      ) as center_lat,
      coalesce(
        extensions.st_x(c.center::extensions.geometry)::double precision,
        (c.bounds_west + c.bounds_east) / 2.0,
        0.0
      ) as center_lon
    from public.cities c
    where c.is_active = true
      and (p_city_id is null or c.id = p_city_id)
      and exists (
        select 1
        from public.issues i
        join public.categories cat on cat.id = i.category_id
        where i.city_id = c.id
          and cat.is_active = true
          and i.location is not null
          and (p_category_id is null or i.category_id = p_category_id)
          and (not v_has_status_filter or i.status = any(p_statuses))
          and (v_is_admin or i.status <> 'rejected'::public.issue_status)
      )
    order by c.name_en asc
  loop
    v_utm_srid := public.utm_srid_for_point(v_city.center_lat, v_city.center_lon);

    for v_row in
      with base as (
        select
          i.id,
          i.city_id,
          i.category_id,
          i.status,
          i.created_at,
          i.due_at,
          i.created_by,
          i.location,
          i.locality,
          coalesce(i.severity_override, c.default_severity)::integer as eff_severity,
          c.is_individual as cat_is_individual,
          (
            not c.is_individual
            or v_is_admin
            or (v_is_authority and public.authority_can_access_issue(i.id))
          ) as can_view_exact,
          extensions.st_y(i.location::extensions.geometry)::double precision as raw_lat,
          extensions.st_x(i.location::extensions.geometry)::double precision as raw_lon
        from public.issues i
        join public.categories c on c.id = i.category_id
        where i.city_id = v_city.id
          and c.is_active = true
          and i.location is not null
          and (p_category_id is null or i.category_id = p_category_id)
          and (not v_has_status_filter or i.status = any(p_statuses))
          and (v_is_admin or i.status <> 'rejected'::public.issue_status)
      ),
      agg as (
        select
          r.issue_id as agg_issue_id,
          count(*)::integer as agg_report_count,
          count(*) filter (where r.kind = 'support' and r.user_id <> b.created_by)::integer as agg_supporter_count,
          coalesce(sum(r.people_affected), 0)::integer as agg_people,
          coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::integer as agg_orig_urgency
        from public.reports r
        join base b on b.id = r.issue_id
        group by r.issue_id
      ),
      rec as (
        select
          b.id as rec_issue_id,
          (
            select count(*)::integer
            from public.issues o
            where o.id <> b.id
              and o.city_id = b.city_id
              and o.category_id = b.category_id
              and o.status <> 'rejected'::public.issue_status
              and extensions.st_dwithin(o.location, b.location, v_rec_radius)
          ) as recurrence_cnt
        from base b
      ),
      projected as (
        select
          b.id,
          b.city_id,
          b.category_id,
          b.locality,
          b.cat_is_individual,
          b.can_view_exact,
          coalesce(agg.agg_report_count, 1)::integer as report_cnt,
          coalesce(agg.agg_supporter_count, 0)::integer as supporter_cnt,
          greatest(1, coalesce(agg.agg_people, 1))::integer as people_cnt,
          p.priority_score as prio_score,
          -- Blur individual-category geometry BEFORE clustering for unauthorized callers
          extensions.st_transform(
            case
              when b.can_view_exact then b.location::extensions.geometry
              else extensions.st_setsrid(
                extensions.st_makepoint(
                  round(b.raw_lon::numeric, v_blur_decimals)::double precision,
                  round(b.raw_lat::numeric, v_blur_decimals)::double precision
                ),
                4326
              )
            end,
            v_utm_srid
          ) as geom_utm
        from base b
        left join agg on agg.agg_issue_id = b.id
        left join rec on rec.rec_issue_id = b.id
        cross join lateral public.compute_priority_details(
          b.status,
          b.created_at,
          b.due_at,
          coalesce(agg.agg_orig_urgency, 2),
          b.eff_severity,
          greatest(1, coalesce(agg.agg_people, 1)),
          coalesce(agg.agg_supporter_count, 0),
          coalesce(rec.recurrence_cnt, 0),
          v_weights,
          v_caps,
          v_levels
        ) p
      ),
      clustered as (
        select
          pr.*,
          extensions.st_clusterdbscan(pr.geom_utm, eps := v_distance_meters, minpoints := v_min_points) over () as local_cid
        from projected pr
      ),
      valid_clusters as (
        select *
        from clustered
        where local_cid is not null
      ),
      cluster_aggs as (
        select
          vc.local_cid,
          extensions.st_centroid(extensions.st_collect(vc.geom_utm)) as centroid_utm,
          count(*)::integer as issue_cnt,
          sum(vc.report_cnt)::integer as total_rep,
          sum(vc.supporter_cnt)::integer as total_sup,
          sum(vc.people_cnt)::integer as total_ppl,
          round(avg(vc.prio_score)::numeric, 1)::double precision as avg_prio,
          round(max(vc.prio_score)::numeric, 1)::double precision as max_prio,
          bool_or(vc.cat_is_individual) as cluster_has_indiv,
          bool_or(not vc.can_view_exact) as cluster_needs_mask
        from valid_clusters vc
        group by vc.local_cid
      ),
      cluster_radius as (
        select
          vc.local_cid,
          round(coalesce(max(extensions.st_distance(vc.geom_utm, ca.centroid_utm)), 0)::numeric, 1)::double precision as rad_m
        from valid_clusters vc
        join cluster_aggs ca on ca.local_cid = vc.local_cid
        group by vc.local_cid
      ),
      cat_counts as (
        select
          vc.local_cid,
          vc.category_id,
          count(*)::integer as cat_cnt,
          sum(vc.prio_score)::double precision as cat_prio
        from valid_clusters vc
        group by vc.local_cid, vc.category_id
      ),
      dominant_cat as (
        select distinct on (cc.local_cid)
          cc.local_cid,
          cc.category_id as dom_cat_id
        from cat_counts cc
        order by cc.local_cid, cc.cat_cnt desc, cc.cat_prio desc, cc.category_id asc
      ),
      locality_counts as (
        select
          vc.local_cid,
          nullif(btrim(vc.locality), '') as loc_val,
          count(*)::integer as loc_cnt
        from valid_clusters vc
        where nullif(btrim(vc.locality), '') is not null
        group by vc.local_cid, nullif(btrim(vc.locality), '')
      ),
      dominant_loc as (
        select distinct on (lc.local_cid)
          lc.local_cid,
          lc.loc_val as dom_locality
        from locality_counts lc
        order by lc.local_cid, lc.loc_cnt desc, lc.loc_val asc
      )
      select
        v_city.id as out_city_id,
        case
          when ca.cluster_needs_mask then round(extensions.st_y(extensions.st_transform(ca.centroid_utm, 4326))::numeric, v_blur_decimals)::double precision
          else extensions.st_y(extensions.st_transform(ca.centroid_utm, 4326))::double precision
        end as out_lat,
        case
          when ca.cluster_needs_mask then round(extensions.st_x(extensions.st_transform(ca.centroid_utm, 4326))::numeric, v_blur_decimals)::double precision
          else extensions.st_x(extensions.st_transform(ca.centroid_utm, 4326))::double precision
        end as out_lon,
        ca.issue_cnt as out_issue_count,
        ca.total_rep as out_total_reports,
        ca.total_sup as out_total_supporters,
        ca.total_ppl as out_total_people_affected,
        dc.dom_cat_id as out_dominant_category_id,
        case
          when ca.cluster_needs_mask then null::text
          else dl.dom_locality
        end as out_locality,
        ca.avg_prio as out_avg_priority_score,
        ca.max_prio as out_max_priority_score,
        case
          when ca.max_prio >= v_lvl_crit then 'critical'
          when ca.max_prio >= v_lvl_high then 'high'
          when ca.max_prio >= v_lvl_med then 'medium'
          else 'low'
        end as out_max_priority_level,
        cr.rad_m as out_radius_meters,
        ca.cluster_has_indiv as out_has_individual
      from cluster_aggs ca
      join cluster_radius cr on cr.local_cid = ca.local_cid
      join dominant_cat dc on dc.local_cid = ca.local_cid
      left join dominant_loc dl on dl.local_cid = ca.local_cid
      order by ca.issue_cnt desc, ca.max_prio desc, ca.total_rep desc
    loop
      v_cluster_seq := v_cluster_seq + 1;
      cluster_id := v_cluster_seq;
      city_id := v_row.out_city_id;
      centroid_latitude := v_row.out_lat;
      centroid_longitude := v_row.out_lon;
      issue_count := v_row.out_issue_count;
      total_reports := v_row.out_total_reports;
      total_supporters := v_row.out_total_supporters;
      total_people_affected := v_row.out_total_people_affected;
      dominant_category_id := v_row.out_dominant_category_id;
      locality := v_row.out_locality;
      avg_priority_score := v_row.out_avg_priority_score;
      max_priority_score := v_row.out_max_priority_score;
      max_priority_level := v_row.out_max_priority_level;
      radius_meters := v_row.out_radius_meters;
      has_individual := v_row.out_has_individual;
      return next;
    end loop;
  end loop;
end;
$$;

revoke all on function public.get_hotspots(uuid, uuid, public.issue_status[]) from public, anon;
grant execute on function public.get_hotspots(uuid, uuid, public.issue_status[]) to authenticated;
