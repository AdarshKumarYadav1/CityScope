-- Phase 5: Civic Issue Priority Scoring, Community Issue Feed, Public Issue Detail,
-- Enhanced Nearby Discovery, and Admin Priority Configuration & Analytics.

-- 1. Additive schema enhancements
alter table public.issues
  add column if not exists updated_at timestamptz not null default now();

update public.issues
set updated_at = greatest(
  created_at,
  coalesce(verified_at, created_at),
  coalesce(assigned_at, created_at),
  coalesce(in_progress_at, created_at),
  coalesce(resolved_at, created_at)
)
where updated_at = created_at;

create or replace function public.set_issues_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_issues_set_updated_at on public.issues;
create trigger trg_issues_set_updated_at
  before update on public.issues
  for each row
  execute function public.set_issues_updated_at();

alter table public.status_history
  add column if not exists is_internal boolean not null default false;

-- Helpful feed, status, and deadline indexes
create index if not exists idx_issues_city_status_updated
  on public.issues (city_id, status, updated_at desc);

create index if not exists idx_issues_created_at_desc
  on public.issues (created_at desc);

create index if not exists idx_issues_due_at_open
  on public.issues (due_at)
  where due_at is not null
    and status in ('reported', 'verified', 'assigned', 'in_progress');

-- 2. Phase 5 configurable priority weights, caps, and bands (idempotent)
insert into public.settings (key, value, description)
values
  (
    'priority_scoring_weights',
    '{"urgency_severity": 25, "people_affected": 20, "community_support": 20, "issue_age": 15, "overdue_deadline": 10, "geographic_recurrence": 10}'::jsonb,
    'Phase 5 server-side priority scoring factor weights (must sum to 100)'
  ),
  (
    'priority_scoring_caps',
    '{"people_affected": 100, "supporters": 20, "age_days": 30, "recurrence_radius_meters": 500, "recurrence_count": 5}'::jsonb,
    'Caps and spatial recurrence parameters for Phase 5 priority scoring'
  ),
  (
    'priority_levels',
    '{"critical": 75, "high": 50, "medium": 30}'::jsonb,
    'Minimum priority score thresholds (0-29 Low, 30-49 Medium, 50-74 High, 75-100 Critical)'
  )
on conflict (key) do update set
  value = excluded.value,
  description = excluded.description,
  updated_at = now();

-- 3. Deterministic, explainable server-side priority scoring helper (0-100)
create or replace function public.compute_priority_details(
  p_status public.issue_status,
  p_created_at timestamptz,
  p_due_at timestamptz,
  p_orig_urgency integer,
  p_effective_severity integer,
  p_total_people_affected integer,
  p_supporter_count integer,
  p_recurrence_count integer,
  p_weights jsonb,
  p_caps jsonb,
  p_levels jsonb
)
returns table (
  priority_score double precision,
  priority_level text,
  is_overdue boolean,
  priority_breakdown jsonb
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_is_closed boolean;
  v_orig_urgency integer;
  v_eff_severity integer;
  v_people integer;
  v_supporters integer;
  v_recurrence integer;

  v_w_urg_sev double precision;
  v_w_people double precision;
  v_w_support double precision;
  v_w_age double precision;
  v_w_overdue double precision;
  v_w_recur double precision;

  v_cap_people double precision;
  v_cap_supporters double precision;
  v_cap_age_days double precision;
  v_cap_recurrence double precision;
  v_rec_radius double precision;

  v_lvl_crit double precision;
  v_lvl_high double precision;
  v_lvl_med double precision;

  v_urg_norm double precision;
  v_pts_urg_sev double precision;
  v_pts_people double precision;
  v_pts_support double precision;
  v_age_days double precision;
  v_pts_age double precision;
  v_is_overdue boolean;
  v_pts_overdue double precision;
  v_pts_recur double precision;
  v_total double precision;
  v_level text;
begin
  v_is_closed := p_status in ('resolved'::public.issue_status, 'rejected'::public.issue_status);

  -- Sanitize numeric inputs (resistant to missing/invalid legacy rows)
  v_orig_urgency := least(3, greatest(1, coalesce(p_orig_urgency, 2)));
  v_eff_severity := least(5, greatest(1, coalesce(p_effective_severity, 3)));
  v_people := greatest(0, coalesce(p_total_people_affected, 1));
  v_supporters := greatest(0, coalesce(p_supporter_count, 0));
  v_recurrence := greatest(0, coalesce(p_recurrence_count, 0));

  v_w_urg_sev := greatest(0.0, coalesce((p_weights ->> 'urgency_severity')::double precision, 25.0));
  v_w_people := greatest(0.0, coalesce((p_weights ->> 'people_affected')::double precision, 20.0));
  v_w_support := greatest(0.0, coalesce((p_weights ->> 'community_support')::double precision, 20.0));
  v_w_age := greatest(0.0, coalesce((p_weights ->> 'issue_age')::double precision, 15.0));
  v_w_overdue := greatest(0.0, coalesce((p_weights ->> 'overdue_deadline')::double precision, 10.0));
  v_w_recur := greatest(0.0, coalesce((p_weights ->> 'geographic_recurrence')::double precision, 10.0));

  v_cap_people := greatest(1.0, coalesce((p_caps ->> 'people_affected')::double precision, 100.0));
  v_cap_supporters := greatest(1.0, coalesce((p_caps ->> 'supporters')::double precision, 20.0));
  v_cap_age_days := greatest(1.0, coalesce((p_caps ->> 'age_days')::double precision, 30.0));
  v_cap_recurrence := greatest(1.0, coalesce((p_caps ->> 'recurrence_count')::double precision, 5.0));
  v_rec_radius := greatest(50.0, coalesce((p_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  v_lvl_crit := coalesce((p_levels ->> 'critical')::double precision, 75.0);
  v_lvl_high := coalesce((p_levels ->> 'high')::double precision, 50.0);
  v_lvl_med := coalesce((p_levels ->> 'medium')::double precision, 30.0);

  -- 1. Urgency & Category/Override Severity (citizen urgency from original report cannot be brigaded)
  v_urg_norm := ((v_orig_urgency::double precision / 3.0) * 0.5) + ((v_eff_severity::double precision / 5.0) * 0.5);
  v_pts_urg_sev := round((v_w_urg_sev * v_urg_norm)::numeric, 1)::double precision;

  -- 2. People affected (capped)
  v_pts_people := round((v_w_people * least(1.0, v_people::double precision / v_cap_people))::numeric, 1)::double precision;

  -- 3. Community support (square-root diminishing returns; original & self-reports excluded by caller)
  v_pts_support := round((v_w_support * sqrt(least(1.0, v_supporters::double precision / v_cap_supporters)))::numeric, 1)::double precision;

  -- 4. Issue age (only accrues while unresolved)
  v_age_days := greatest(0.0, extract(epoch from (now() - coalesce(p_created_at, now()))) / 86400.0);
  if v_is_closed then
    v_pts_age := 0.0;
  else
    v_pts_age := round((v_w_age * least(1.0, v_age_days / v_cap_age_days))::numeric, 1)::double precision;
  end if;

  -- 5. Overdue deadline (only while unresolved and valid due_at has passed)
  v_is_overdue := (not v_is_closed) and p_due_at is not null and p_due_at < now();
  if v_is_overdue then
    v_pts_overdue := round(v_w_overdue::numeric, 1)::double precision;
  else
    v_pts_overdue := 0.0;
  end if;

  -- 6. Geographic recurrence (diminishing returns on nearby same-category issues in same city)
  v_pts_recur := round((v_w_recur * sqrt(least(1.0, v_recurrence::double precision / v_cap_recurrence)))::numeric, 1)::double precision;

  v_total := least(
    100.0,
    greatest(
      0.0,
      round((v_pts_urg_sev + v_pts_people + v_pts_support + v_pts_age + v_pts_overdue + v_pts_recur)::numeric, 1)::double precision
    )
  );

  v_level := case
    when v_total >= v_lvl_crit then 'critical'
    when v_total >= v_lvl_high then 'high'
    when v_total >= v_lvl_med then 'medium'
    else 'low'
  end;

  return query
  select
    v_total,
    v_level,
    v_is_overdue,
    jsonb_build_object(
      'urgency_severity', jsonb_build_object(
        'score', v_pts_urg_sev,
        'max', round(v_w_urg_sev::numeric, 1)::double precision,
        'urgency', v_orig_urgency,
        'severity', v_eff_severity
      ),
      'people_affected', jsonb_build_object(
        'score', v_pts_people,
        'max', round(v_w_people::numeric, 1)::double precision,
        'value', v_people,
        'cap', v_cap_people::integer
      ),
      'community_support', jsonb_build_object(
        'score', v_pts_support,
        'max', round(v_w_support::numeric, 1)::double precision,
        'value', v_supporters,
        'cap', v_cap_supporters::integer
      ),
      'geographic_recurrence', jsonb_build_object(
        'score', v_pts_recur,
        'max', round(v_w_recur::numeric, 1)::double precision,
        'value', v_recurrence,
        'radius_meters', v_rec_radius::integer
      ),
      'issue_age', jsonb_build_object(
        'score', v_pts_age,
        'max', round(v_w_age::numeric, 1)::double precision,
        'days', round(v_age_days::numeric, 1)::double precision,
        'cap_days', v_cap_age_days::integer
      ),
      'overdue_deadline', jsonb_build_object(
        'score', v_pts_overdue,
        'max', round(v_w_overdue::numeric, 1)::double precision,
        'is_overdue', v_is_overdue
      )
    );
end;
$$;

revoke all on function public.compute_priority_details(
  public.issue_status, timestamptz, timestamptz, integer, integer, integer, integer, integer, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.compute_priority_details(
  public.issue_status, timestamptz, timestamptz, integer, integer, integer, integer, integer, jsonb, jsonb, jsonb
) to authenticated;

-- 4. Admin Priority Configuration RPC (normalized sum = 100, admin only, audited)
create or replace function public.admin_update_priority_config(
  p_weights jsonb,
  p_caps jsonb,
  p_levels jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_w_urg_sev double precision;
  v_w_people double precision;
  v_w_support double precision;
  v_w_age double precision;
  v_w_overdue double precision;
  v_w_recur double precision;
  v_sum double precision;

  v_cap_people integer;
  v_cap_supporters integer;
  v_cap_age_days integer;
  v_rec_radius integer;
  v_rec_count integer;

  v_lvl_crit integer;
  v_lvl_high integer;
  v_lvl_med integer;

  v_clean_weights jsonb;
  v_clean_caps jsonb;
  v_clean_levels jsonb;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  if p_weights is null or jsonb_typeof(p_weights) <> 'object' then
    raise exception 'ERR_INVALID_PRIORITY_WEIGHTS';
  end if;

  v_w_urg_sev := (p_weights ->> 'urgency_severity')::double precision;
  v_w_people := (p_weights ->> 'people_affected')::double precision;
  v_w_support := (p_weights ->> 'community_support')::double precision;
  v_w_age := (p_weights ->> 'issue_age')::double precision;
  v_w_overdue := (p_weights ->> 'overdue_deadline')::double precision;
  v_w_recur := (p_weights ->> 'geographic_recurrence')::double precision;

  if v_w_urg_sev is null or v_w_people is null or v_w_support is null
     or v_w_age is null or v_w_overdue is null or v_w_recur is null
     or v_w_urg_sev < 0 or v_w_people < 0 or v_w_support < 0
     or v_w_age < 0 or v_w_overdue < 0 or v_w_recur < 0 then
    raise exception 'ERR_INVALID_PRIORITY_WEIGHTS';
  end if;

  v_sum := v_w_urg_sev + v_w_people + v_w_support + v_w_age + v_w_overdue + v_w_recur;
  if abs(v_sum - 100.0) > 0.01 then
    raise exception 'ERR_INVALID_PRIORITY_WEIGHTS';
  end if;

  if p_caps is null or jsonb_typeof(p_caps) <> 'object' then
    raise exception 'ERR_INVALID_PRIORITY_CAPS';
  end if;

  v_cap_people := (p_caps ->> 'people_affected')::integer;
  v_cap_supporters := (p_caps ->> 'supporters')::integer;
  v_cap_age_days := (p_caps ->> 'age_days')::integer;
  v_rec_radius := coalesce((p_caps ->> 'recurrence_radius_meters')::integer, 500);
  v_rec_count := coalesce((p_caps ->> 'recurrence_count')::integer, 5);

  if v_cap_people is null or v_cap_people <= 0
     or v_cap_supporters is null or v_cap_supporters <= 0
     or v_cap_age_days is null or v_cap_age_days <= 0
     or v_rec_radius < 50 or v_rec_radius > 5000
     or v_rec_count <= 0 then
    raise exception 'ERR_INVALID_PRIORITY_CAPS';
  end if;

  if p_levels is null or jsonb_typeof(p_levels) <> 'object' then
    raise exception 'ERR_INVALID_PRIORITY_LEVELS';
  end if;

  v_lvl_crit := (p_levels ->> 'critical')::integer;
  v_lvl_high := (p_levels ->> 'high')::integer;
  v_lvl_med := (p_levels ->> 'medium')::integer;

  if v_lvl_crit is null or v_lvl_high is null or v_lvl_med is null
     or not (v_lvl_crit <= 100 and v_lvl_crit > v_lvl_high and v_lvl_high > v_lvl_med and v_lvl_med > 0) then
    raise exception 'ERR_INVALID_PRIORITY_LEVELS';
  end if;

  v_clean_weights := jsonb_build_object(
    'urgency_severity', round(v_w_urg_sev::numeric, 2),
    'people_affected', round(v_w_people::numeric, 2),
    'community_support', round(v_w_support::numeric, 2),
    'issue_age', round(v_w_age::numeric, 2),
    'overdue_deadline', round(v_w_overdue::numeric, 2),
    'geographic_recurrence', round(v_w_recur::numeric, 2)
  );
  v_clean_caps := jsonb_build_object(
    'people_affected', v_cap_people,
    'supporters', v_cap_supporters,
    'age_days', v_cap_age_days,
    'recurrence_radius_meters', v_rec_radius,
    'recurrence_count', v_rec_count
  );
  v_clean_levels := jsonb_build_object(
    'critical', v_lvl_crit,
    'high', v_lvl_high,
    'medium', v_lvl_med
  );

  insert into public.settings (key, value, description, updated_at)
  values
    ('priority_scoring_weights', v_clean_weights, 'Phase 5 server-side priority scoring factor weights (must sum to 100)', now()),
    ('priority_scoring_caps', v_clean_caps, 'Caps and spatial recurrence parameters for Phase 5 priority scoring', now()),
    ('priority_levels', v_clean_levels, 'Minimum priority score thresholds (0-29 Low, 30-49 Medium, 50-74 High, 75-100 Critical)', now())
  on conflict (key) do update set
    value = excluded.value,
    updated_at = now();

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'priority_config_updated',
    'settings',
    null,
    jsonb_build_object(
      'weights', v_clean_weights,
      'caps', v_clean_caps,
      'levels', v_clean_levels
    )
  );

  return jsonb_build_object(
    'weights', v_clean_weights,
    'caps', v_clean_caps,
    'levels', v_clean_levels
  );
end;
$$;

revoke all on function public.admin_update_priority_config(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.admin_update_priority_config(jsonb, jsonb, jsonb) to authenticated;

-- 5. Admin Priority Summary Read RPC (server-calculated scores + breakdowns for all issues)
create or replace function public.admin_list_issues_with_priority()
returns table (
  issue_id uuid,
  priority_score double precision,
  priority_level text,
  is_overdue boolean,
  priority_breakdown jsonb,
  recurrence_count integer,
  orig_urgency smallint,
  supporter_count integer,
  report_count integer,
  total_people_affected integer,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';
  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  return query
  with agg as (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as agg_report_count,
      count(*) filter (where r.kind = 'support' and r.user_id <> i.created_by)::integer as agg_supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as agg_people,
      coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::smallint as agg_orig_urgency
    from public.reports r
    join public.issues i on i.id = r.issue_id
    group by r.issue_id
  ),
  rec as (
    select
      i.id as rec_issue_id,
      (
        select count(*)::integer
        from public.issues o
        where o.id <> i.id
          and o.city_id = i.city_id
          and o.category_id = i.category_id
          and o.status <> 'rejected'::public.issue_status
          and extensions.st_dwithin(o.location, i.location, v_rec_radius)
      ) as recurrence_cnt
    from public.issues i
  )
  select
    i.id as issue_id,
    p.priority_score,
    p.priority_level,
    p.is_overdue,
    p.priority_breakdown,
    coalesce(rec.recurrence_cnt, 0)::integer as recurrence_count,
    coalesce(agg.agg_orig_urgency, 2::smallint) as orig_urgency,
    coalesce(agg.agg_supporter_count, 0)::integer as supporter_count,
    coalesce(agg.agg_report_count, 0)::integer as report_count,
    coalesce(agg.agg_people, 1)::integer as total_people_affected,
    i.updated_at
  from public.issues i
  join public.categories c on c.id = i.category_id
  left join agg on agg.agg_issue_id = i.id
  left join rec on rec.rec_issue_id = i.id
  cross join lateral public.compute_priority_details(
    i.status,
    i.created_at,
    i.due_at,
    coalesce(agg.agg_orig_urgency, 2)::integer,
    coalesce(i.severity_override, c.default_severity)::integer,
    coalesce(agg.agg_people, 1),
    coalesce(agg.agg_supporter_count, 0),
    coalesce(rec.recurrence_cnt, 0),
    v_weights,
    v_caps,
    v_levels
  ) p
  order by p.priority_score desc, i.created_at asc;
end;
$$;

revoke all on function public.admin_list_issues_with_priority() from public, anon;
grant execute on function public.admin_list_issues_with_priority() to authenticated;

-- 6. Authority Priority Work Queue RPC (preserves strict city + department isolation & zero PII)
create or replace function public.authority_list_priority_issues()
returns table (
  issue_id uuid,
  city_id uuid,
  category_id uuid,
  department_id uuid,
  assigned_to uuid,
  title text,
  status public.issue_status,
  severity_override smallint,
  effective_severity smallint,
  latitude double precision,
  longitude double precision,
  location_name text,
  locality text,
  rejection_reason text,
  resolution_note text,
  created_at timestamptz,
  updated_at timestamptz,
  verified_at timestamptz,
  assigned_at timestamptz,
  in_progress_at timestamptz,
  resolved_at timestamptz,
  due_at timestamptz,
  report_count integer,
  supporter_count integer,
  total_people_affected integer,
  orig_urgency smallint,
  avg_urgency double precision,
  original_description text,
  priority_score double precision,
  priority_level text,
  is_overdue boolean,
  priority_breakdown jsonb,
  can_verify boolean,
  can_assign boolean,
  can_resolve boolean,
  can_reject boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_authority() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';
  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  return query
  with my_assignments as (
    select
      aa.city_id,
      aa.department_id,
      bool_or(aa.can_verify) as can_verify,
      bool_or(coalesce(aa.can_verify, false)) as can_assign,
      bool_or(aa.can_resolve) as can_resolve,
      bool_or(aa.can_reject) as can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    where aa.user_id = v_user_id
      and aa.is_active = true
      and d.is_active = true
    group by aa.city_id, aa.department_id
  ),
  scoped_issues as (
    select
      i.*,
      c.default_severity,
      ma.can_verify,
      ma.can_assign,
      ma.can_resolve,
      ma.can_reject
    from public.issues i
    join public.categories c on c.id = i.category_id
    join my_assignments ma on ma.city_id = i.city_id and ma.department_id = i.department_id
    where i.assigned_to is null or i.assigned_to = v_user_id
  ),
  agg as (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as report_count,
      count(*) filter (where r.kind = 'support' and r.user_id <> si.created_by)::integer as supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as total_people_affected,
      coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::smallint as orig_urgency,
      avg(r.urgency)::double precision as avg_urgency,
      max(case when r.kind = 'original' then r.description else null end) as original_description
    from public.reports r
    join scoped_issues si on si.id = r.issue_id
    group by r.issue_id
  ),
  rec as (
    select
      si.id as rec_issue_id,
      (
        select count(*)::integer
        from public.issues o
        where o.id <> si.id
          and o.city_id = si.city_id
          and o.category_id = si.category_id
          and o.status <> 'rejected'::public.issue_status
          and extensions.st_dwithin(o.location, si.location, v_rec_radius)
      ) as recurrence_cnt
    from scoped_issues si
  )
  select
    si.id as issue_id,
    si.city_id,
    si.category_id,
    si.department_id,
    si.assigned_to,
    si.title,
    si.status,
    si.severity_override,
    coalesce(si.severity_override, si.default_severity)::smallint as effective_severity,
    extensions.st_y(si.location::extensions.geometry)::double precision as latitude,
    extensions.st_x(si.location::extensions.geometry)::double precision as longitude,
    si.location_name,
    si.locality,
    si.rejection_reason,
    si.resolution_note,
    si.created_at,
    si.updated_at,
    si.verified_at,
    si.assigned_at,
    si.in_progress_at,
    si.resolved_at,
    si.due_at,
    coalesce(agg.report_count, 0)::integer as report_count,
    coalesce(agg.supporter_count, 0)::integer as supporter_count,
    coalesce(agg.total_people_affected, 1)::integer as total_people_affected,
    coalesce(agg.orig_urgency, 2::smallint) as orig_urgency,
    agg.avg_urgency,
    agg.original_description,
    p.priority_score,
    p.priority_level,
    p.is_overdue,
    p.priority_breakdown,
    si.can_verify,
    si.can_assign,
    si.can_resolve,
    si.can_reject
  from scoped_issues si
  left join agg on agg.agg_issue_id = si.id
  left join rec on rec.rec_issue_id = si.id
  cross join lateral public.compute_priority_details(
    si.status,
    si.created_at,
    si.due_at,
    coalesce(agg.orig_urgency, 2)::integer,
    coalesce(si.severity_override, si.default_severity)::integer,
    coalesce(agg.total_people_affected, 1),
    coalesce(agg.supporter_count, 0),
    coalesce(rec.recurrence_cnt, 0),
    v_weights,
    v_caps,
    v_levels
  ) p
  order by
    case when si.status in ('resolved'::public.issue_status, 'rejected'::public.issue_status) then 1 else 0 end asc,
    case p.priority_level
      when 'critical' then 1
      when 'high' then 2
      when 'medium' then 3
      else 4
    end asc,
    p.priority_score desc,
    p.is_overdue desc,
    si.created_at asc;
end;
$$;

revoke all on function public.authority_list_priority_issues() from public, anon;
grant execute on function public.authority_list_priority_issues() to authenticated;

-- 7. Citizen Community Feed RPC (server paginated, filtered, sorted, zero reporter PII, individual privacy masked)
create or replace function public.get_community_feed(
  p_filter text default 'all',
  p_sort text default 'recent',
  p_category_id uuid default null,
  p_status public.issue_status default null,
  p_search text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_radius_meters double precision default 5000,
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  issue_id uuid,
  city_id uuid,
  category_id uuid,
  department_id uuid,
  title text,
  description_preview text,
  status public.issue_status,
  created_at timestamptz,
  updated_at timestamptz,
  resolved_at timestamptz,
  is_individual boolean,
  locality text,
  location_name text,
  latitude double precision,
  longitude double precision,
  distance_meters double precision,
  urgency smallint,
  supporter_count integer,
  report_count integer,
  total_people_affected integer,
  priority_score double precision,
  priority_level text,
  priority_breakdown jsonb,
  thumbnail_path text,
  already_supported boolean,
  is_own_issue boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_is_active boolean;
  v_filter text;
  v_sort text;
  v_search text;
  v_limit integer;
  v_offset integer;
  v_radius double precision;
  v_has_coords boolean;
  v_point extensions.geography;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active into v_is_active from public.profiles p where p.id = v_user_id;
  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  v_filter := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  if v_filter not in ('all', 'nearby', 'most_supported', 'recently_reported', 'recently_updated', 'high_urgency', 'resolved') then
    raise exception 'ERR_INVALID_FILTER';
  end if;

  v_sort := lower(coalesce(nullif(btrim(p_sort), ''), 'recent'));
  if v_sort not in ('recent', 'recently_updated', 'most_supported', 'highest_priority', 'nearby') then
    v_sort := 'recent';
  end if;

  -- Clamp pagination strictly to prevent unbounded table reads
  v_limit := least(greatest(coalesce(p_limit, 12), 1), 25);
  v_offset := least(greatest(coalesce(p_offset, 0), 0), 5000);
  v_radius := least(greatest(coalesce(p_radius_meters, 5000), 100), 25000);
  v_search := left(nullif(btrim(coalesce(p_search, '')), ''), 120);

  v_has_coords := p_latitude is not null and p_longitude is not null;
  if v_has_coords then
    if not (p_latitude between -90 and 90 and p_longitude between -180 and 180) then
      raise exception 'ERR_INVALID_COORDINATES';
    end if;
    v_point := extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography;
  elsif v_filter = 'nearby' then
    raise exception 'ERR_INVALID_COORDINATES';
  end if;

  -- Never expose rejected issues publicly through community feed
  if p_status = 'rejected'::public.issue_status then
    return;
  end if;

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';
  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  return query
  with base as (
    select
      i.*,
      c.default_severity,
      c.is_individual as cat_is_individual,
      case
        when v_has_coords then extensions.st_distance(i.location, v_point)::double precision
        else null::double precision
      end as raw_dist
    from public.issues i
    join public.categories c on c.id = i.category_id
    where c.is_active = true
      and i.status <> 'rejected'::public.issue_status
      and (p_category_id is null or i.category_id = p_category_id)
      and (p_status is null or i.status = p_status)
      and (v_filter <> 'resolved' or i.status = 'resolved'::public.issue_status)
      and (v_filter <> 'nearby' or extensions.st_dwithin(i.location, v_point, v_radius))
  ),
  agg as (
    select
      r.issue_id as agg_id,
      count(*)::integer as report_count,
      count(*) filter (where r.kind = 'support' and r.user_id <> b.created_by)::integer as supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as total_people_affected,
      coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::smallint as orig_urgency,
      max(case when r.kind = 'original' then r.description else null end) as orig_description,
      coalesce(bool_or(r.user_id = v_user_id and r.kind = 'support'), false) as already_supported
    from public.reports r
    join base b on b.id = r.issue_id
    group by r.issue_id
  ),
  filtered as (
    select
      b.*,
      coalesce(agg.report_count, 0)::integer as agg_report_count,
      coalesce(agg.supporter_count, 0)::integer as agg_supporter_count,
      coalesce(agg.total_people_affected, 1)::integer as agg_people,
      coalesce(agg.orig_urgency, 2::smallint) as agg_urgency,
      agg.orig_description as agg_description,
      coalesce(agg.already_supported, false) as agg_supported,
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
    left join agg on agg.agg_id = b.id
    where (v_filter <> 'high_urgency' or coalesce(agg.orig_urgency, 2) = 3)
      and (
        v_search is null
        or b.title ilike ('%' || v_search || '%')
        or coalesce(agg.orig_description, '') ilike ('%' || v_search || '%')
        -- Guard against locality oracle probing on individual-privacy categories
        or (not b.cat_is_individual and coalesce(b.locality, '') ilike ('%' || v_search || '%'))
      )
  ),
  scored as (
    select
      f.*,
      p.priority_score,
      p.priority_level,
      p.priority_breakdown,
      (
        select m.storage_path
        from public.media m
        where m.issue_id = f.id
          and m.purpose = 'report'::public.media_purpose
          and m.media_type = 'photo'::public.media_type
        order by m.created_at asc
        limit 1
      ) as raw_thumb_path,
      count(*) over () as full_count
    from filtered f
    cross join lateral public.compute_priority_details(
      f.status,
      f.created_at,
      f.due_at,
      f.agg_urgency::integer,
      coalesce(f.severity_override, f.default_severity)::integer,
      f.agg_people,
      f.agg_supporter_count,
      f.recurrence_cnt,
      v_weights,
      v_caps,
      v_levels
    ) p
  )
  select
    s.id as issue_id,
    s.city_id,
    s.category_id,
    s.department_id,
    s.title,
    left(coalesce(s.agg_description, ''), 180) as description_preview,
    s.status,
    s.created_at,
    s.updated_at,
    s.resolved_at,
    s.cat_is_individual as is_individual,
    case
      when s.cat_is_individual then null::text
      else s.locality
    end as locality,
    case
      when s.cat_is_individual then null::text
      else s.location_name
    end as location_name,
    case
      when s.cat_is_individual then null::double precision
      else extensions.st_y(s.location::extensions.geometry)::double precision
    end as latitude,
    case
      when s.cat_is_individual then null::double precision
      else extensions.st_x(s.location::extensions.geometry)::double precision
    end as longitude,
    case
      when s.cat_is_individual or s.raw_dist is null then null::double precision
      else round(s.raw_dist::numeric, 1)::double precision
    end as distance_meters,
    s.agg_urgency as urgency,
    s.agg_supporter_count as supporter_count,
    s.agg_report_count as report_count,
    s.agg_people as total_people_affected,
    s.priority_score,
    s.priority_level,
    s.priority_breakdown,
    case
      when s.cat_is_individual and s.created_by <> v_user_id and not s.agg_supported then null::text
      else s.raw_thumb_path
    end as thumbnail_path,
    s.agg_supported as already_supported,
    (s.created_by = v_user_id) as is_own_issue,
    s.full_count as total_count
  from scored s
  order by
    (case
      when v_sort = 'nearby' or (v_sort = 'recent' and v_filter = 'nearby')
        then coalesce(s.raw_dist, 1e12::double precision)
      else 0.0::double precision
    end) asc,
    (case
      when v_sort = 'most_supported' or (v_sort = 'recent' and v_filter = 'most_supported')
        then -(s.agg_supporter_count::double precision)
      else 0.0::double precision
    end) asc,
    (case
      when v_sort = 'highest_priority' or (v_sort = 'recent' and v_filter = 'high_urgency')
        then -(s.priority_score::double precision)
      else 0.0::double precision
    end) asc,
    (case
      when v_sort = 'recently_updated' or (v_sort = 'recent' and v_filter = 'recently_updated')
        then -(extract(epoch from s.updated_at)::double precision)
      else 0.0::double precision
    end) asc,
    s.created_at desc,
    s.id asc
  limit v_limit
  offset v_offset;
end;
$$;

revoke all on function public.get_community_feed(
  text, text, uuid, public.issue_status, text, double precision, double precision, double precision, integer, integer
) from public, anon;
grant execute on function public.get_community_feed(
  text, text, uuid, public.issue_status, text, double precision, double precision, double precision, integer, integer
) to authenticated;

-- 8. Enhanced Nearby Issues RPC v2 (keeps get_nearby_issues(4 args) untouched for 00013 tests & mobile backward compat)
create or replace function public.get_nearby_issues_v2(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_meters double precision default 3000,
  p_category_id uuid default null,
  p_status public.issue_status default null,
  p_urgency smallint default null,
  p_recent_days integer default null,
  p_limit integer default 100
)
returns table (
  issue_id uuid,
  city_id uuid,
  category_id uuid,
  department_id uuid,
  title text,
  description_preview text,
  status public.issue_status,
  created_at timestamptz,
  updated_at timestamptz,
  resolved_at timestamptz,
  is_individual boolean,
  latitude double precision,
  longitude double precision,
  distance_meters double precision,
  location_name text,
  locality text,
  urgency smallint,
  supporter_count integer,
  report_count integer,
  total_people_affected integer,
  priority_score double precision,
  priority_level text,
  thumbnail_path text,
  already_supported boolean,
  is_own_issue boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_is_active boolean;
  v_point extensions.geography;
  v_city_id uuid;
  v_radius double precision;
  v_limit integer;
  v_blur_decimals integer;
  v_cutoff timestamptz;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active into v_is_active from public.profiles p where p.id = v_user_id;
  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  if not coalesce(p_latitude >= -90 and p_latitude <= 90, false)
     or not coalesce(p_longitude >= -180 and p_longitude <= 180, false) then
    raise exception 'ERR_INVALID_COORDINATES';
  end if;

  if p_status = 'rejected'::public.issue_status then
    return;
  end if;

  v_radius := least(greatest(coalesce(p_radius_meters, 3000), 100), 25000);
  v_limit := least(greatest(coalesce(p_limit, 100), 1), 100);
  v_cutoff := case
    when p_recent_days is not null and p_recent_days > 0 then now() - ((least(p_recent_days, 365)::text || ' days')::interval)
    else null::timestamptz
  end;

  select coalesce((s.value #>> '{}')::integer, 2)
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';
  v_blur_decimals := coalesce(v_blur_decimals, 2);

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';
  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  v_point := extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography;

  select c.id
  into v_city_id
  from public.cities c
  where c.is_active = true
    and c.bounds_south is not null
    and c.bounds_west is not null
    and c.bounds_north is not null
    and c.bounds_east is not null
    and p_latitude between c.bounds_south and c.bounds_north
    and p_longitude between c.bounds_west and c.bounds_east
  order by extensions.st_distance(c.center, v_point) asc
  limit 1;

  if v_city_id is null then
    raise exception 'ERR_OUTSIDE_CITY';
  end if;

  return query
  with candidates as (
    select
      i.*,
      c.default_severity,
      c.is_individual as cat_is_individual,
      extensions.st_distance(i.location, v_point)::double precision as raw_dist
    from public.issues i
    join public.categories c on c.id = i.category_id
    where i.city_id = v_city_id
      and c.is_active = true
      and i.status <> 'rejected'::public.issue_status
      and (p_category_id is null or i.category_id = p_category_id)
      and (p_status is null or i.status = p_status)
      and (v_cutoff is null or i.created_at >= v_cutoff)
      and extensions.st_dwithin(i.location, v_point, v_radius)
  ),
  agg as (
    select
      r.issue_id as agg_id,
      count(*)::integer as agg_report_count,
      count(*) filter (where r.kind = 'support' and r.user_id <> c.created_by)::integer as agg_supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as agg_people,
      coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::smallint as agg_orig_urgency,
      max(case when r.kind = 'original' then r.description else null end) as agg_orig_description,
      coalesce(bool_or(r.user_id = v_user_id and r.kind = 'support'), false) as agg_supported
    from public.reports r
    join candidates c on c.id = r.issue_id
    group by r.issue_id
  ),
  rec as (
    select
      c.id as rec_issue_id,
      (
        select count(*)::integer
        from public.issues o
        where o.id <> c.id
          and o.city_id = c.city_id
          and o.category_id = c.category_id
          and o.status <> 'rejected'::public.issue_status
          and extensions.st_dwithin(o.location, c.location, v_rec_radius)
      ) as recurrence_cnt
    from candidates c
  )
  select
    cand.id as issue_id,
    cand.city_id,
    cand.category_id,
    cand.department_id,
    cand.title,
    left(coalesce(agg.agg_orig_description, ''), 180) as description_preview,
    cand.status,
    cand.created_at,
    cand.updated_at,
    cand.resolved_at,
    cand.cat_is_individual as is_individual,
    case
      when cand.cat_is_individual and cand.created_by <> v_user_id then
        round(extensions.st_y(cand.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_y(cand.location::extensions.geometry)::double precision
    end as latitude,
    case
      when cand.cat_is_individual and cand.created_by <> v_user_id then
        round(extensions.st_x(cand.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_x(cand.location::extensions.geometry)::double precision
    end as longitude,
    case
      when cand.cat_is_individual then null::double precision
      else round(cand.raw_dist::numeric, 1)::double precision
    end as distance_meters,
    case
      when cand.cat_is_individual and cand.created_by <> v_user_id then null::text
      else cand.location_name
    end as location_name,
    case
      when cand.cat_is_individual and cand.created_by <> v_user_id then null::text
      else cand.locality
    end as locality,
    coalesce(agg.agg_orig_urgency, 2::smallint) as urgency,
    coalesce(agg.agg_supporter_count, 0)::integer as supporter_count,
    coalesce(agg.agg_report_count, 0)::integer as report_count,
    coalesce(agg.agg_people, 1)::integer as total_people_affected,
    p.priority_score,
    p.priority_level,
    case
      when cand.cat_is_individual and cand.created_by <> v_user_id and not coalesce(agg.agg_supported, false) then null::text
      else (
        select m.storage_path
        from public.media m
        where m.issue_id = cand.id
          and m.purpose = 'report'::public.media_purpose
          and m.media_type = 'photo'::public.media_type
        order by m.created_at asc
        limit 1
      )
    end as thumbnail_path,
    coalesce(agg.agg_supported, false) as already_supported,
    (cand.created_by = v_user_id) as is_own_issue
  from candidates cand
  left join agg on agg.agg_id = cand.id
  left join rec on rec.rec_issue_id = cand.id
  cross join lateral public.compute_priority_details(
    cand.status,
    cand.created_at,
    cand.due_at,
    coalesce(agg.agg_orig_urgency, 2)::integer,
    coalesce(cand.severity_override, cand.default_severity)::integer,
    coalesce(agg.agg_people, 1),
    coalesce(agg.agg_supporter_count, 0),
    coalesce(rec.recurrence_cnt, 0),
    v_weights,
    v_caps,
    v_levels
  ) p
  where (p_urgency is null or coalesce(agg.agg_orig_urgency, 2) = p_urgency)
  order by cand.raw_dist asc, p.priority_score desc, cand.created_at desc
  limit v_limit;
end;
$$;

revoke all on function public.get_nearby_issues_v2(
  double precision, double precision, double precision, uuid, public.issue_status, smallint, integer, integer
) from public, anon;
grant execute on function public.get_nearby_issues_v2(
  double precision, double precision, double precision, uuid, public.issue_status, smallint, integer, integer
) to authenticated;

-- 9. Complete Citizen Public Issue Detail RPC (evolves existing jsonb payload, redacts internal notes & private coords)
create or replace function public.get_issue_citizen_detail(p_issue_id uuid)
returns jsonb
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
  v_allowed boolean;
  v_issue record;
  v_blur_decimals integer;
  v_weights jsonb;
  v_caps jsonb;
  v_levels jsonb;
  v_rec_radius double precision;
  v_report_count integer;
  v_supporter_count integer;
  v_total_people integer;
  v_orig_urgency smallint;
  v_orig_description text;
  v_already_supported boolean;
  v_recurrence_cnt integer;
  v_priority record;
  v_history jsonb;
  v_media jsonb;
  v_can_view_exact boolean;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active into v_is_active from public.profiles p where p.id = v_user_id;
  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  select
    i.*,
    c.default_severity,
    c.is_individual as cat_is_individual
  into v_issue
  from public.issues i
  join public.categories c on c.id = i.category_id
  where i.id = p_issue_id;

  if not found then
    raise exception 'ERR_ISSUE_NOT_FOUND';
  end if;

  v_is_admin := public.is_admin();
  v_is_authority := public.authority_can_access_issue(p_issue_id);

  select (
    v_is_admin
    or v_is_authority
    or public.issue_is_non_individual(p_issue_id)
    or exists (
      select 1 from public.reports r
      where r.issue_id = p_issue_id and r.user_id = v_user_id
    )
  ) into v_allowed;

  if not coalesce(v_allowed, false) then
    raise exception 'ERR_FORBIDDEN';
  end if;

  -- Rejected issues are hidden from unrelated citizens
  if v_issue.status = 'rejected'::public.issue_status
     and not (v_is_admin or v_is_authority or v_issue.created_by = v_user_id or exists (
       select 1 from public.reports r where r.issue_id = p_issue_id and r.user_id = v_user_id
     )) then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select coalesce((s.value #>> '{}')::integer, 2)
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';
  v_blur_decimals := coalesce(v_blur_decimals, 2);

  select s.value into v_weights from public.settings s where s.key = 'priority_scoring_weights';
  select s.value into v_caps from public.settings s where s.key = 'priority_scoring_caps';
  select s.value into v_levels from public.settings s where s.key = 'priority_levels';
  v_rec_radius := greatest(50.0, coalesce((v_caps ->> 'recurrence_radius_meters')::double precision, 500.0));

  select
    count(*)::integer,
    count(*) filter (where r.kind = 'support' and r.user_id <> v_issue.created_by)::integer,
    coalesce(sum(r.people_affected), 0)::integer,
    coalesce(max(case when r.kind = 'original' then r.urgency else null end), 2)::smallint,
    max(case when r.kind = 'original' then r.description else null end),
    coalesce(bool_or(r.user_id = v_user_id and r.kind = 'support'), false)
  into
    v_report_count,
    v_supporter_count,
    v_total_people,
    v_orig_urgency,
    v_orig_description,
    v_already_supported
  from public.reports r
  where r.issue_id = p_issue_id;

  select count(*)::integer
  into v_recurrence_cnt
  from public.issues o
  where o.id <> v_issue.id
    and o.city_id = v_issue.city_id
    and o.category_id = v_issue.category_id
    and o.status <> 'rejected'::public.issue_status
    and extensions.st_dwithin(o.location, v_issue.location, v_rec_radius);

  select *
  into v_priority
  from public.compute_priority_details(
    v_issue.status,
    v_issue.created_at,
    v_issue.due_at,
    coalesce(v_orig_urgency, 2)::integer,
    coalesce(v_issue.severity_override, v_issue.default_severity)::integer,
    greatest(1, coalesce(v_total_people, 1)),
    coalesce(v_supporter_count, 0),
    coalesce(v_recurrence_cnt, 0),
    v_weights,
    v_caps,
    v_levels
  );

  v_can_view_exact := (not v_issue.cat_is_individual) or v_is_admin or v_is_authority or (v_issue.created_by = v_user_id);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sh.id,
        'from_status', sh.from_status,
        'to_status', sh.to_status,
        'note', case
          when sh.is_internal and not (v_is_admin or v_is_authority) then null::text
          else sh.note
        end,
        'actor_role', coalesce(p.role::text, 'citizen'),
        'created_at', sh.created_at
      )
      order by sh.created_at asc
    ),
    '[]'::jsonb
  )
  into v_history
  from public.status_history sh
  left join public.profiles p on p.id = sh.changed_by
  where sh.issue_id = p_issue_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'purpose', m.purpose,
        'media_type', m.media_type,
        'storage_path', m.storage_path,
        'created_at', m.created_at
      )
      order by m.created_at asc
    ),
    '[]'::jsonb
  )
  into v_media
  from public.media m
  where m.issue_id = p_issue_id;

  return jsonb_build_object(
    'issue', jsonb_build_object(
      'issue_id', v_issue.id,
      'city_id', v_issue.city_id,
      'category_id', v_issue.category_id,
      'department_id', v_issue.department_id,
      'title', v_issue.title,
      'description', v_orig_description,
      'status', v_issue.status,
      'created_at', v_issue.created_at,
      'updated_at', v_issue.updated_at,
      'verified_at', v_issue.verified_at,
      'resolved_at', v_issue.resolved_at,
      'resolution_note', v_issue.resolution_note,
      'rejection_reason', v_issue.rejection_reason,
      'is_individual', v_issue.cat_is_individual,
      'locality', case when v_can_view_exact then v_issue.locality else null::text end,
      'location_name', case when v_can_view_exact then v_issue.location_name else null::text end,
      'latitude', case
        when v_can_view_exact then extensions.st_y(v_issue.location::extensions.geometry)::double precision
        else round(extensions.st_y(v_issue.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      end,
      'longitude', case
        when v_can_view_exact then extensions.st_x(v_issue.location::extensions.geometry)::double precision
        else round(extensions.st_x(v_issue.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      end,
      'urgency', coalesce(v_orig_urgency, 2),
      'supporter_count', coalesce(v_supporter_count, 0),
      'report_count', coalesce(v_report_count, 0),
      'total_people_affected', coalesce(v_total_people, 1),
      'priority_score', v_priority.priority_score,
      'priority_level', v_priority.priority_level,
      'priority_breakdown', v_priority.priority_breakdown,
      'already_supported', coalesce(v_already_supported, false),
      'is_own_issue', (v_issue.created_by = v_user_id)
    ),
    'status_history', v_history,
    'media', v_media
  );
end;
$$;

revoke all on function public.get_issue_citizen_detail(uuid) from public, anon;
grant execute on function public.get_issue_citizen_detail(uuid) to authenticated;
