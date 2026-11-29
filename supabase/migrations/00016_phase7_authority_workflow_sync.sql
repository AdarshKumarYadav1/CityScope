-- Phase 7: Synchronize Authority Workflow RPC signatures, support All-Cities (NULL city_id)
-- assignments, add can_assign column, support intermediate progress notes, and target due dates.

-- 1. Extend authority_assignments for can_assign & optional All-Cities (NULL city_id) scope
alter table public.authority_assignments
  add column if not exists can_assign boolean not null default true;

alter table public.authority_assignments
  alter column city_id drop not null;

create unique index if not exists idx_authority_assignments_user_dept_null_city
  on public.authority_assignments (user_id, department_id)
  where city_id is null;

-- 2. Update authority_can_access_issue to support both city-specific and All-Cities assignments
create or replace function public.authority_can_access_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.issues i
    join public.profiles p on p.id = auth.uid()
    join public.authority_assignments aa
      on aa.user_id = p.id
     and (aa.city_id is null or aa.city_id = i.city_id)
     and aa.department_id = i.department_id
     and aa.is_active = true
    join public.departments d
      on d.id = aa.department_id
     and d.is_active = true
    where i.id = p_issue_id
      and p.role = 'authority'::public.user_role
      and p.is_active = true
      and i.department_id is not null
      and (i.assigned_to is null or i.assigned_to = auth.uid())
  );
$$;

revoke execute on function public.authority_can_access_issue(uuid) from public, anon;
grant execute on function public.authority_can_access_issue(uuid) to authenticated;

-- 3. Update authority_list_issues & authority_list_priority_issues to honor NULL city_id & can_assign
create or replace function public.authority_list_issues()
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
  verified_at timestamptz,
  assigned_at timestamptz,
  in_progress_at timestamptz,
  resolved_at timestamptz,
  due_at timestamptz,
  report_count integer,
  supporter_count integer,
  total_people_affected integer,
  avg_urgency double precision,
  original_description text,
  can_verify boolean,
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
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  if not public.is_authority() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  return query
  with my_assignments as (
    select
      c.id as resolved_city_id,
      aa.department_id,
      bool_or(aa.can_verify) as can_verify,
      bool_or(aa.can_resolve) as can_resolve,
      bool_or(aa.can_reject) as can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    join public.cities c on (aa.city_id is null or c.id = aa.city_id)
    where aa.user_id = v_user_id
      and aa.is_active = true
      and d.is_active = true
    group by c.id, aa.department_id
  ),
  agg as (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as report_count,
      count(*) filter (where r.kind = 'support')::integer as supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as total_people_affected,
      avg(r.urgency)::double precision as avg_urgency,
      max(case when r.kind = 'original' then r.description else null end) as original_description
    from public.reports r
    group by r.issue_id
  )
  select
    i.id as issue_id,
    i.city_id,
    i.category_id,
    i.department_id,
    i.assigned_to,
    i.title,
    i.status,
    i.severity_override,
    coalesce(i.severity_override, c.default_severity)::smallint as effective_severity,
    extensions.st_y(i.location::extensions.geometry)::double precision as latitude,
    extensions.st_x(i.location::extensions.geometry)::double precision as longitude,
    i.location_name,
    i.locality,
    i.rejection_reason,
    i.resolution_note,
    i.created_at,
    i.verified_at,
    i.assigned_at,
    i.in_progress_at,
    i.resolved_at,
    i.due_at,
    coalesce(agg.report_count, 0)::integer as report_count,
    coalesce(agg.supporter_count, 0)::integer as supporter_count,
    coalesce(agg.total_people_affected, 0)::integer as total_people_affected,
    agg.avg_urgency,
    agg.original_description,
    ma.can_verify,
    ma.can_resolve,
    ma.can_reject
  from public.issues i
  join public.categories c on c.id = i.category_id
  join my_assignments ma on ma.resolved_city_id = i.city_id and ma.department_id = i.department_id
  left join agg on agg.agg_issue_id = i.id
  where i.assigned_to is null or i.assigned_to = v_user_id
  order by i.created_at desc;
end;
$$;

revoke all on function public.authority_list_issues() from public, anon;
grant execute on function public.authority_list_issues() to authenticated;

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
      c.id as resolved_city_id,
      aa.department_id,
      bool_or(aa.can_verify) as can_verify,
      bool_or(aa.can_assign) as can_assign,
      bool_or(aa.can_resolve) as can_resolve,
      bool_or(aa.can_reject) as can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    join public.cities c on (aa.city_id is null or c.id = aa.city_id)
    where aa.user_id = v_user_id
      and aa.is_active = true
      and d.is_active = true
    group by c.id, aa.department_id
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
    join my_assignments ma on ma.resolved_city_id = i.city_id and ma.department_id = i.department_id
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

-- 4. Frontend-synchronized transition_issue_status overload
-- Supports: 'verify' | 'assign' | 'start_progress' | 'progress_note' | 'resolve' | 'reject' | 'reopen'
-- Preserves the legacy 00013 positional signature so all existing SQL tests continue passing.
create or replace function public.transition_issue_status(
  p_issue_id uuid,
  p_action text,
  p_note text default null,
  p_department_id uuid default null,
  p_assigned_to uuid default null,
  p_due_at timestamptz default null,
  p_resolution_storage_path text default null
)
returns table (
  issue_id uuid,
  from_status public.issue_status,
  to_status public.issue_status,
  department_id uuid,
  assigned_to uuid,
  verified_at timestamptz,
  assigned_at timestamptz,
  in_progress_at timestamptz,
  resolved_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_actor_role public.user_role;
  v_actor_active boolean;
  v_is_admin boolean;
  v_is_authority boolean;
  v_can_verify boolean := false;
  v_can_assign boolean := false;
  v_can_resolve boolean := false;
  v_can_reject boolean := false;
  v_issue public.issues;
  v_action text;
  v_note text;
  v_to_status public.issue_status;
  v_max_image_kb integer;
  v_storage_path text;
  v_obj_meta jsonb;
  v_mime text;
  v_size bigint;
  v_has_resolution_photo boolean := false;
  v_next_dept uuid;
  v_next_assigned_to uuid;
  v_next_due_at timestamptz;
  v_next_verified_at timestamptz;
  v_next_assigned_at timestamptz;
  v_next_in_progress_at timestamptz;
  v_next_resolved_at timestamptz;
  v_next_resolution_note text;
  v_next_rejection_reason text;
  v_notif_type text;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.role, p.is_active
  into v_actor_role, v_actor_active
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_actor_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  v_is_admin := public.is_admin();
  v_is_authority := public.authority_can_access_issue(p_issue_id);

  if not v_is_admin and not v_is_authority then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select (s.value ->> 'max_image_kb')::integer
  into v_max_image_kb
  from public.settings s
  where s.key = 'media_limits';

  if v_max_image_kb is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  select i.*
  into v_issue
  from public.issues i
  where i.id = p_issue_id
  for update of i;

  if not found then
    raise exception 'ERR_ISSUE_NOT_FOUND';
  end if;

  if v_is_authority and not v_is_admin then
    select
      coalesce(bool_or(aa.can_verify), false),
      coalesce(bool_or(aa.can_assign), false),
      coalesce(bool_or(aa.can_resolve), false),
      coalesce(bool_or(aa.can_reject), false)
    into v_can_verify, v_can_assign, v_can_resolve, v_can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    where aa.user_id = v_user_id
      and (aa.city_id is null or aa.city_id = v_issue.city_id)
      and aa.department_id = v_issue.department_id
      and aa.is_active = true
      and d.is_active = true;
  end if;

  v_action := lower(btrim(coalesce(p_action, '')));
  v_note := nullif(btrim(coalesce(p_note, '')), '');
  v_storage_path := nullif(btrim(coalesce(p_resolution_storage_path, '')), '');

  if v_storage_path is not null then
    if position('..' in v_storage_path) > 0
       or left(v_storage_path, char_length(v_user_id::text) + 1) <> (v_user_id::text || '/') then
      raise exception 'ERR_INVALID_MEDIA_PATH';
    end if;

    select o.metadata
    into v_obj_meta
    from storage.objects o
    where o.bucket_id = 'issue-media'
      and o.name = v_storage_path;

    if not found then
      raise exception 'ERR_MEDIA_NOT_FOUND';
    end if;

    v_mime := lower(coalesce(v_obj_meta ->> 'mimetype', ''));
    v_size := nullif(v_obj_meta ->> 'size', '')::bigint;

    if v_mime like 'image/%' then
      if v_size is null or v_size <= 0 or v_size > (v_max_image_kb::bigint * 1024) then
        raise exception 'ERR_IMAGE_TOO_LARGE';
      end if;
    else
      raise exception 'ERR_INVALID_MEDIA_TYPE';
    end if;
  end if;

  v_next_dept := v_issue.department_id;
  v_next_assigned_to := v_issue.assigned_to;
  v_next_due_at := coalesce(p_due_at, v_issue.due_at);
  v_next_verified_at := v_issue.verified_at;
  v_next_assigned_at := v_issue.assigned_at;
  v_next_in_progress_at := v_issue.in_progress_at;
  v_next_resolved_at := v_issue.resolved_at;
  v_next_resolution_note := v_issue.resolution_note;
  v_next_rejection_reason := v_issue.rejection_reason;

  if v_is_admin and p_department_id is not null then
    if not exists (
      select 1 from public.departments d where d.id = p_department_id and d.is_active = true
    ) then
      raise exception 'ERR_INVALID_DEPARTMENT';
    end if;
    v_next_dept := p_department_id;
  end if;

  if v_is_admin and p_assigned_to is not null then
    if v_next_dept is null then
      raise exception 'ERR_DEPARTMENT_REQUIRED';
    end if;
    if not exists (
      select 1
      from public.profiles p
      join public.authority_assignments aa on aa.user_id = p.id
      where p.id = p_assigned_to
        and p.role = 'authority'::public.user_role
        and p.is_active = true
        and aa.is_active = true
        and (aa.city_id is null or aa.city_id = v_issue.city_id)
        and aa.department_id = v_next_dept
    ) then
      raise exception 'ERR_INVALID_AUTHORITY_ASSIGNEE';
    end if;
    v_next_assigned_to := p_assigned_to;
  end if;

  if v_action = 'verify' then
    if v_issue.status <> 'reported'::public.issue_status then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_verify) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    v_to_status := 'verified'::public.issue_status;
    v_next_verified_at := coalesce(v_issue.verified_at, now());
    v_notif_type := 'verified';

  elsif v_action = 'assign' then
    if v_issue.status not in ('reported'::public.issue_status, 'verified'::public.issue_status) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_assign or v_can_verify) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_next_dept is null then
      raise exception 'ERR_DEPARTMENT_REQUIRED';
    end if;
    v_to_status := 'assigned'::public.issue_status;
    v_next_verified_at := coalesce(v_issue.verified_at, now());
    v_next_assigned_at := coalesce(v_issue.assigned_at, now());
    if not v_is_admin and v_is_authority and v_next_assigned_to is null then
      v_next_assigned_to := v_user_id;
    end if;
    v_notif_type := 'assigned';

  elsif v_action = 'start_progress' then
    if v_issue.status <> 'assigned'::public.issue_status then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_assign or v_can_resolve) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    v_to_status := 'in_progress'::public.issue_status;
    v_next_in_progress_at := coalesce(v_issue.in_progress_at, now());
    if not v_is_admin and v_is_authority and v_next_assigned_to is null then
      v_next_assigned_to := v_user_id;
    end if;
    v_notif_type := 'in_progress';

  elsif v_action = 'progress_note' then
    if v_issue.status not in ('assigned'::public.issue_status, 'in_progress'::public.issue_status) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_assign or v_can_resolve) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_note is null then
      raise exception 'ERR_NOTE_REQUIRED';
    end if;
    v_to_status := v_issue.status;
    v_notif_type := 'progress_note';

  elsif v_action = 'resolve' then
    if v_issue.status not in ('assigned'::public.issue_status, 'in_progress'::public.issue_status) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_resolve) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_note is null then
      raise exception 'ERR_RESOLUTION_NOTE_REQUIRED';
    end if;

    v_has_resolution_photo := v_storage_path is not null
      or exists (
        select 1
        from public.media m
        where m.issue_id = p_issue_id
          and m.purpose = 'resolution'::public.media_purpose
          and m.media_type = 'photo'::public.media_type
      );

    if not v_has_resolution_photo then
      raise exception 'ERR_RESOLUTION_PHOTO_REQUIRED';
    end if;

    v_to_status := 'resolved'::public.issue_status;
    v_next_in_progress_at := coalesce(v_issue.in_progress_at, now());
    if not v_is_admin and v_is_authority and v_next_assigned_to is null then
      v_next_assigned_to := v_user_id;
    end if;
    v_next_resolution_note := v_note;
    v_next_resolved_at := now();
    v_notif_type := 'resolved';

  elsif v_action = 'reject' then
    if v_issue.status not in (
      'reported'::public.issue_status,
      'verified'::public.issue_status,
      'assigned'::public.issue_status,
      'in_progress'::public.issue_status
    ) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_reject) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_note is null then
      raise exception 'ERR_REJECTION_REASON_REQUIRED';
    end if;
    v_to_status := 'rejected'::public.issue_status;
    v_next_rejection_reason := v_note;
    v_notif_type := 'rejected';

  elsif v_action = 'reopen' then
    if not v_is_admin then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_issue.status not in ('resolved'::public.issue_status, 'rejected'::public.issue_status) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if v_note is null then
      raise exception 'ERR_REOPEN_REASON_REQUIRED';
    end if;
    v_to_status := 'verified'::public.issue_status;
    v_next_verified_at := coalesce(v_issue.verified_at, now());
    v_next_resolved_at := null;
    v_notif_type := 'verified';

  else
    raise exception 'ERR_INVALID_STATUS_TRANSITION';
  end if;

  update public.issues
  set
    status = v_to_status,
    department_id = v_next_dept,
    assigned_to = v_next_assigned_to,
    due_at = v_next_due_at,
    verified_at = v_next_verified_at,
    assigned_at = v_next_assigned_at,
    in_progress_at = v_next_in_progress_at,
    resolved_at = v_next_resolved_at,
    resolution_note = v_next_resolution_note,
    rejection_reason = v_next_rejection_reason,
    updated_at = now()
  where id = p_issue_id;

  if v_storage_path is not null then
    insert into public.media (
      issue_id,
      report_id,
      uploaded_by,
      purpose,
      media_type,
      storage_path
    )
    values (
      p_issue_id,
      null,
      v_user_id,
      'resolution'::public.media_purpose,
      'photo'::public.media_type,
      v_storage_path
    );
  end if;

  insert into public.status_history (
    issue_id,
    from_status,
    to_status,
    changed_by,
    note
  )
  values (
    p_issue_id,
    v_issue.status,
    v_to_status,
    v_user_id,
    v_note
  );

  insert into public.audit_logs (
    actor_id,
    actor_role,
    action,
    target_type,
    target_id,
    details
  )
  values (
    v_user_id,
    v_actor_role,
    'transition_issue_status:' || v_action,
    'issue',
    p_issue_id,
    jsonb_build_object(
      'action', v_action,
      'from_status', v_issue.status::text,
      'to_status', v_to_status::text,
      'note', v_note,
      'due_at', v_next_due_at
    )
  );

  insert into public.notifications (user_id, issue_id, type)
  select distinct r.user_id, p_issue_id, v_notif_type
  from public.reports r
  where r.issue_id = p_issue_id;

  return query
  select
    p_issue_id,
    v_issue.status,
    v_to_status,
    v_next_dept,
    v_next_assigned_to,
    v_next_verified_at,
    v_next_assigned_at,
    v_next_in_progress_at,
    v_next_resolved_at;
end;
$$;

revoke all on function public.transition_issue_status(uuid, text, text, uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.transition_issue_status(uuid, text, text, uuid, uuid, timestamptz, text) to authenticated;
