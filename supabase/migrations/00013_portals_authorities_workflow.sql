-- Phase 5/Portals: Multi-portal roles, municipal authority assignments, audit logs,
-- citizen portal tracking RPCs, admin user/authority management RPCs, and secure status workflow.

-- 1. Additive schema enhancements (preserving all existing columns & data)
alter table public.profiles
  add column if not exists phone text null,
  add column if not exists is_active boolean not null default true;

revoke update on public.profiles from authenticated;
grant update (full_name, language, phone) on public.profiles to authenticated;

alter table public.departments
  add column if not exists description text null,
  add column if not exists is_active boolean not null default true;

alter table public.categories
  add column if not exists description_en text null,
  add column if not exists description_hi text null;

alter table public.issues
  add column if not exists assigned_to uuid null references public.profiles(id),
  add column if not exists assigned_at timestamptz null,
  add column if not exists in_progress_at timestamptz null,
  add column if not exists due_at timestamptz null;

create index if not exists idx_issues_dept_city_status
  on public.issues (city_id, department_id, status);

create index if not exists idx_issues_assigned_to
  on public.issues (assigned_to)
  where assigned_to is not null;

-- 2. Municipal authority assignments table (city + department scoped)
create table if not exists public.authority_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete restrict,
  city_id uuid not null references public.cities(id) on delete restrict,
  can_verify boolean not null default true,
  can_resolve boolean not null default true,
  can_reject boolean not null default false,
  is_active boolean not null default true,
  created_by uuid null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, department_id, city_id)
);

create index if not exists idx_authority_assignments_user
  on public.authority_assignments (user_id)
  where is_active = true;

create index if not exists idx_authority_assignments_dept_city
  on public.authority_assignments (department_id, city_id)
  where is_active = true;

alter table public.authority_assignments enable row level security;
revoke all on public.authority_assignments from anon, public;

create policy "authority_assignments_select_own_or_admin"
  on public.authority_assignments for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "authority_assignments_admin_all"
  on public.authority_assignments for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Audit log table for admin & authority actions
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  actor_role public.user_role not null,
  action text not null,
  target_type text not null,
  target_id uuid null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at
  on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, public;
revoke insert, update, delete on public.audit_logs from authenticated;

create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- 4. Security helper functions
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'::public.user_role
      and p.is_active = true
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.is_authority()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'authority'::public.user_role
      and p.is_active = true
  );
$$;

revoke execute on function public.is_authority() from public, anon;
grant execute on function public.is_authority() to authenticated;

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
     and aa.city_id = i.city_id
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

-- 5. RLS updates for authority isolation & citizen issue tracking
create policy "issues_select_authority"
  on public.issues for select
  to authenticated
  using (public.authority_can_access_issue(id));

drop policy if exists "media_select_policy" on public.media;
create policy "media_select_policy"
  on public.media for select
  to authenticated
  using (
    uploaded_by = auth.uid()
    or public.is_admin()
    or public.issue_is_non_individual(media.issue_id)
    or public.authority_can_access_issue(media.issue_id)
    or exists (
      select 1
      from public.reports r
      where r.issue_id = media.issue_id
        and r.user_id = auth.uid()
    )
  );

drop policy if exists "issue_media_select_policy" on storage.objects;
create policy "issue_media_select_policy"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'issue-media'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1
        from public.media m
        where m.storage_path = name
          and (
            public.issue_is_non_individual(m.issue_id)
            or public.authority_can_access_issue(m.issue_id)
            or exists (
              select 1
              from public.reports r
              where r.issue_id = m.issue_id
                and r.user_id = auth.uid()
            )
          )
      )
    )
  );

drop policy if exists "status_history_select_admin" on public.status_history;
create policy "status_history_select_authorized"
  on public.status_history for select
  to authenticated
  using (
    public.is_admin()
    or public.authority_can_access_issue(issue_id)
    or exists (
      select 1
      from public.reports r
      where r.issue_id = status_history.issue_id
        and r.user_id = auth.uid()
    )
  );

-- 6. Harden find_similar_issues and submit_report against disabled accounts (is_active = false)
create or replace function public.find_similar_issues(
  p_category_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_title text
)
returns table (
  issue_id uuid,
  category_id uuid,
  title text,
  status public.issue_status,
  supporter_count integer,
  report_count integer,
  total_people_affected integer,
  distance_meters double precision,
  location_name text,
  locality text,
  is_title_similar boolean,
  is_individual boolean,
  created_at timestamptz,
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
  v_radius_meters double precision;
  v_similarity_min double precision;
  v_max_results integer;
  v_cache_ttl_hours integer;
  v_cache_key text;
  v_submitted_locality text;
  v_title text;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active into v_is_active
  from public.profiles p
  where p.id = v_user_id;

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

  if p_category_id is null or not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.is_active = true
  ) then
    raise exception 'ERR_INVALID_CATEGORY';
  end if;

  select (s.value #>> '{}')::double precision
  into v_radius_meters
  from public.settings s
  where s.key = 'duplicate_radius_meters';

  select (s.value #>> '{}')::double precision
  into v_similarity_min
  from public.settings s
  where s.key = 'duplicate_text_similarity_min';

  select (s.value #>> '{}')::integer
  into v_max_results
  from public.settings s
  where s.key = 'duplicate_max_results';

  select (s.value ->> 'cache_ttl_hours')::integer
  into v_cache_ttl_hours
  from public.settings s
  where s.key = 'geocode';

  if v_radius_meters is null or v_radius_meters <= 0
     or v_similarity_min is null or v_similarity_min < 0 or v_similarity_min > 1
     or v_max_results is null or v_max_results <= 0
     or v_cache_ttl_hours is null or v_cache_ttl_hours <= 0 then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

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

  v_cache_key := public.geocode_cache_key(p_latitude, p_longitude);
  select nullif(btrim(coalesce(gc.response ->> 'locality', '')), '')
  into v_submitted_locality
  from public.geocode_cache gc
  where gc.key = v_cache_key
    and gc.created_at >= now() - ((v_cache_ttl_hours::text || ' hours')::interval);

  v_title := btrim(coalesce(p_title, ''));

  return query
  with candidates as (
    select
      i.id as cand_issue_id,
      i.category_id as cand_category_id,
      i.title as cand_title,
      i.status as cand_status,
      i.locality as cand_locality,
      i.location_name as cand_location_name,
      i.created_at as cand_created_at,
      i.created_by as cand_created_by,
      c.is_individual as cand_is_individual,
      extensions.st_distance(i.location, v_point)::double precision as raw_distance_meters,
      case
        when v_title = '' then 0::double precision
        else extensions.similarity(lower(i.title), lower(v_title))::double precision
      end as raw_title_similarity,
      (
        v_submitted_locality is not null
        and i.locality is not null
        and lower(btrim(i.locality)) = lower(v_submitted_locality)
      ) as locality_matched
    from public.issues i
    join public.categories c on c.id = i.category_id
    where i.city_id = v_city_id
      and i.category_id = p_category_id
      and c.is_active = true
      and i.status in (
        'reported'::public.issue_status,
        'verified'::public.issue_status,
        'assigned'::public.issue_status,
        'in_progress'::public.issue_status
      )
      and extensions.st_dwithin(i.location, v_point, v_radius_meters)
  ),
  agg as (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as agg_report_count,
      count(*) filter (where r.kind = 'support')::integer as agg_supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as agg_people_affected,
      coalesce(bool_or(r.user_id = v_user_id and r.kind = 'support'), false) as agg_already_supported
    from public.reports r
    where r.issue_id in (select cand.cand_issue_id from candidates cand)
    group by r.issue_id
  )
  select
    cand.cand_issue_id as issue_id,
    cand.cand_category_id as category_id,
    cand.cand_title as title,
    cand.cand_status as status,
    coalesce(agg.agg_supporter_count, 0)::integer as supporter_count,
    coalesce(agg.agg_report_count, 0)::integer as report_count,
    coalesce(agg.agg_people_affected, 0)::integer as total_people_affected,
    case
      when cand.cand_is_individual then null::double precision
      else round(cand.raw_distance_meters::numeric, 1)::double precision
    end as distance_meters,
    case
      when cand.cand_is_individual then null::text
      else cand.cand_location_name
    end as location_name,
    case
      when cand.cand_is_individual then null::text
      else cand.cand_locality
    end as locality,
    (v_title <> '' and cand.raw_title_similarity >= v_similarity_min) as is_title_similar,
    cand.cand_is_individual as is_individual,
    cand.cand_created_at as created_at,
    coalesce(agg.agg_already_supported, false) as already_supported,
    (cand.cand_created_by = v_user_id) as is_own_issue
  from candidates cand
  left join agg on agg.agg_issue_id = cand.cand_issue_id
  order by
    cand.raw_distance_meters asc,
    cand.locality_matched desc,
    cand.raw_title_similarity desc,
    cand.cand_created_at desc
  limit v_max_results;
end;
$$;

-- Check active account status inside submit_report as well
create or replace function public.submit_report(
  p_issue_id uuid default null,
  p_category_id uuid default null,
  p_title text default null,
  p_description text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_urgency smallint default null,
  p_people_affected integer default null,
  p_media jsonb default '[]'::jsonb
)
returns table (
  issue_id uuid,
  report_id uuid,
  kind public.report_kind,
  report_count integer,
  supporter_count integer,
  total_people_affected integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_is_active boolean;
  v_title text;
  v_description text;
  v_title_max integer;
  v_desc_max integer;
  v_max_media integer;
  v_max_image_kb integer;
  v_max_video_mb integer;
  v_cache_ttl_hours integer;
  v_people_opts jsonb;
  v_urgency smallint;
  v_people_affected integer;
  v_city_id uuid;
  v_point extensions.geography;
  v_cache_key text;
  v_cache_resp jsonb;
  v_location_name text;
  v_locality text;
  v_media_arr jsonb;
  v_media_count integer;
  v_item jsonb;
  v_storage_path text;
  v_obj_meta jsonb;
  v_mime text;
  v_size bigint;
  v_media_type public.media_type;
  v_validated_media jsonb := '[]'::jsonb;
  v_res_issue_id uuid;
  v_res_report_id uuid;
  v_res_kind public.report_kind;
  v_existing_status public.issue_status;
  v_existing_created_by uuid;
  v_report_count integer;
  v_supporter_count integer;
  v_total_people_affected integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select p.is_active into v_is_active
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not v_is_active then
    raise exception 'ERR_ACCOUNT_DISABLED';
  end if;

  select
    (s.value ->> 'title_max_length')::integer,
    (s.value ->> 'description_max_length')::integer,
    (s.value ->> 'max_media_per_report')::integer
  into v_title_max, v_desc_max, v_max_media
  from public.settings s
  where s.key = 'report_limits';

  select
    (s.value ->> 'max_image_kb')::integer,
    (s.value ->> 'max_video_mb')::integer
  into v_max_image_kb, v_max_video_mb
  from public.settings s
  where s.key = 'media_limits';

  select s.value
  into v_people_opts
  from public.settings s
  where s.key = 'people_affected_options';

  select (s.value ->> 'cache_ttl_hours')::integer
  into v_cache_ttl_hours
  from public.settings s
  where s.key = 'geocode';

  if v_title_max is null
     or v_desc_max is null
     or v_max_media is null
     or v_max_image_kb is null
     or v_max_video_mb is null
     or v_people_opts is null
     or jsonb_typeof(v_people_opts) <> 'array'
     or v_cache_ttl_hours is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > v_desc_max then
    raise exception 'ERR_DESCRIPTION_TOO_LONG';
  end if;

  v_media_arr := coalesce(p_media, '[]'::jsonb);
  if jsonb_typeof(v_media_arr) <> 'array' then
    raise exception 'ERR_INVALID_MEDIA';
  end if;

  v_media_count := jsonb_array_length(v_media_arr);
  if v_media_count > v_max_media then
    raise exception 'ERR_TOO_MANY_MEDIA';
  end if;

  for v_item in select * from jsonb_array_elements(v_media_arr)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'ERR_INVALID_MEDIA';
    end if;

    v_storage_path := btrim(coalesce(v_item ->> 'storage_path', ''));
    if v_storage_path = ''
       or position('..' in v_storage_path) > 0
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
      v_media_type := 'photo'::public.media_type;
      if v_size is null or v_size <= 0 or v_size > (v_max_image_kb::bigint * 1024) then
        raise exception 'ERR_IMAGE_TOO_LARGE';
      end if;
    elsif v_mime like 'video/%' then
      v_media_type := 'video'::public.media_type;
      if v_size is null or v_size <= 0 or v_size > (v_max_video_mb::bigint * 1024 * 1024) then
        raise exception 'ERR_VIDEO_TOO_LARGE';
      end if;
    else
      raise exception 'ERR_INVALID_MEDIA_TYPE';
    end if;

    v_validated_media := v_validated_media || jsonb_build_array(
      jsonb_build_object(
        'storage_path', v_storage_path,
        'media_type', v_media_type::text
      )
    );
  end loop;

  if p_issue_id is null then
    if not coalesce(p_latitude >= -90 and p_latitude <= 90, false)
       or not coalesce(p_longitude >= -180 and p_longitude <= 180, false) then
      raise exception 'ERR_INVALID_COORDINATES';
    end if;

    if p_category_id is null or not exists (
      select 1 from public.categories c where c.id = p_category_id and c.is_active = true
    ) then
      raise exception 'ERR_INVALID_CATEGORY';
    end if;

    v_title := btrim(coalesce(p_title, ''));
    if v_title = '' then
      raise exception 'ERR_TITLE_REQUIRED';
    end if;
    if char_length(v_title) > v_title_max then
      raise exception 'ERR_TITLE_TOO_LONG';
    end if;

    if p_urgency is null or p_urgency not between 1 and 3 then
      raise exception 'ERR_INVALID_URGENCY';
    end if;
    v_urgency := p_urgency;

    v_people_affected := coalesce(p_people_affected, 1);
    if not exists (
      select 1
      from jsonb_array_elements_text(v_people_opts) as opt(val)
      where opt.val::integer = v_people_affected
    ) then
      raise exception 'ERR_INVALID_PEOPLE_AFFECTED';
    end if;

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

    v_cache_key := public.geocode_cache_key(p_latitude, p_longitude);
    select gc.response
    into v_cache_resp
    from public.geocode_cache gc
    where gc.key = v_cache_key
      and gc.created_at >= now() - ((v_cache_ttl_hours::text || ' hours')::interval);

    if found and v_cache_resp is not null then
      v_location_name := nullif(btrim(coalesce(v_cache_resp ->> 'location_name', '')), '');
      v_locality := nullif(btrim(coalesce(v_cache_resp ->> 'locality', '')), '');
    end if;

    insert into public.issues (
      city_id,
      category_id,
      title,
      location,
      location_name,
      locality,
      status,
      created_by,
      is_demo
    )
    values (
      v_city_id,
      p_category_id,
      v_title,
      v_point,
      v_location_name,
      v_locality,
      'reported'::public.issue_status,
      v_user_id,
      false
    )
    returning id into v_res_issue_id;

    v_res_kind := 'original'::public.report_kind;

    insert into public.reports (
      issue_id,
      user_id,
      kind,
      description,
      urgency,
      people_affected
    )
    values (
      v_res_issue_id,
      v_user_id,
      v_res_kind,
      v_description,
      v_urgency,
      v_people_affected
    )
    returning id into v_res_report_id;

    insert into public.status_history (
      issue_id,
      from_status,
      to_status,
      changed_by
    )
    values (
      v_res_issue_id,
      null,
      'reported'::public.issue_status,
      v_user_id
    );
  else
    if p_urgency is not null and p_urgency not between 1 and 3 then
      raise exception 'ERR_INVALID_URGENCY';
    end if;
    v_urgency := coalesce(p_urgency, 2::smallint);

    if p_people_affected is not null and not exists (
      select 1
      from jsonb_array_elements_text(v_people_opts) as opt(val)
      where opt.val::integer = p_people_affected
    ) then
      raise exception 'ERR_INVALID_PEOPLE_AFFECTED';
    end if;
    v_people_affected := coalesce(p_people_affected, 1);

    select i.status, i.created_by
    into v_existing_status, v_existing_created_by
    from public.issues i
    where i.id = p_issue_id
    for update of i;

    if not found then
      raise exception 'ERR_ISSUE_NOT_FOUND';
    end if;

    if v_existing_status = 'resolved'::public.issue_status then
      raise exception 'ERR_ISSUE_RESOLVED';
    end if;

    if v_existing_status = 'rejected'::public.issue_status then
      raise exception 'ERR_ISSUE_REJECTED';
    end if;

    if v_existing_status not in (
      'reported'::public.issue_status,
      'verified'::public.issue_status,
      'assigned'::public.issue_status,
      'in_progress'::public.issue_status
    ) then
      raise exception 'ERR_ISSUE_NOT_ACTIVE';
    end if;

    if v_existing_created_by = v_user_id or exists (
      select 1
      from public.reports r
      where r.issue_id = p_issue_id
        and r.user_id = v_user_id
        and r.kind = 'original'::public.report_kind
    ) then
      raise exception 'ERR_SELF_SUPPORT';
    end if;

    v_res_issue_id := p_issue_id;
    v_res_kind := 'support'::public.report_kind;

    begin
      insert into public.reports (
        issue_id,
        user_id,
        kind,
        description,
        urgency,
        people_affected
      )
      values (
        v_res_issue_id,
        v_user_id,
        v_res_kind,
        v_description,
        v_urgency,
        v_people_affected
      )
      returning id into v_res_report_id;
    exception
      when unique_violation then
        raise exception 'ERR_ALREADY_SUPPORTED';
    end;
  end if;

  insert into public.media (
    issue_id,
    report_id,
    uploaded_by,
    purpose,
    media_type,
    storage_path
  )
  select
    v_res_issue_id,
    v_res_report_id,
    v_user_id,
    'report'::public.media_purpose,
    (m ->> 'media_type')::public.media_type,
    m ->> 'storage_path'
  from jsonb_array_elements(v_validated_media) as m;

  select
    count(*)::integer,
    count(*) filter (where r.kind = 'support')::integer,
    coalesce(sum(r.people_affected), 0)::integer
  into v_report_count, v_supporter_count, v_total_people_affected
  from public.reports r
  where r.issue_id = v_res_issue_id;

  return query
  select
    v_res_issue_id,
    v_res_report_id,
    v_res_kind,
    v_report_count,
    v_supporter_count,
    v_total_people_affected;
end;
$$;

-- 7. Citizen Portal RPCs: My Reports, Nearby Issues, and Issue Detail
create or replace function public.get_my_reported_issues()
returns table (
  issue_id uuid,
  city_id uuid,
  category_id uuid,
  department_id uuid,
  title text,
  status public.issue_status,
  resolution_note text,
  rejection_reason text,
  created_at timestamptz,
  verified_at timestamptz,
  resolved_at timestamptz,
  is_individual boolean,
  locality text,
  location_name text,
  latitude double precision,
  longitude double precision,
  my_report_id uuid,
  my_report_kind public.report_kind,
  my_description text,
  my_urgency smallint,
  my_people_affected integer,
  my_reported_at timestamptz,
  report_count integer,
  supporter_count integer,
  total_people_affected integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_blur_decimals integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select coalesce((s.value #>> '{}')::integer, 2)
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';

  v_blur_decimals := coalesce(v_blur_decimals, 2);

  return query
  select
    i.id as issue_id,
    i.city_id,
    i.category_id,
    i.department_id,
    i.title,
    i.status,
    i.resolution_note,
    i.rejection_reason,
    i.created_at,
    i.verified_at,
    i.resolved_at,
    c.is_individual,
    case
      when c.is_individual and i.created_by <> v_user_id then null::text
      else i.locality
    end as locality,
    case
      when c.is_individual and i.created_by <> v_user_id then null::text
      else i.location_name
    end as location_name,
    case
      when c.is_individual and i.created_by <> v_user_id then
        round(extensions.st_y(i.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_y(i.location::extensions.geometry)::double precision
    end as latitude,
    case
      when c.is_individual and i.created_by <> v_user_id then
        round(extensions.st_x(i.location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_x(i.location::extensions.geometry)::double precision
    end as longitude,
    my_r.id as my_report_id,
    my_r.kind as my_report_kind,
    my_r.description as my_description,
    my_r.urgency as my_urgency,
    my_r.people_affected as my_people_affected,
    my_r.created_at as my_reported_at,
    coalesce(agg.report_count, 0)::integer as report_count,
    coalesce(agg.supporter_count, 0)::integer as supporter_count,
    coalesce(agg.total_people_affected, 0)::integer as total_people_affected
  from public.reports my_r
  join public.issues i on i.id = my_r.issue_id
  join public.categories c on c.id = i.category_id
  left join (
    select
      r.issue_id as agg_issue_id,
      count(*)::integer as report_count,
      count(*) filter (where r.kind = 'support')::integer as supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as total_people_affected
    from public.reports r
    group by r.issue_id
  ) agg on agg.agg_issue_id = i.id
  where my_r.user_id = v_user_id
  order by my_r.created_at desc;
end;
$$;

revoke all on function public.get_my_reported_issues() from public, anon;
grant execute on function public.get_my_reported_issues() to authenticated;

create or replace function public.get_nearby_issues(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_meters double precision default 3000,
  p_category_id uuid default null
)
returns table (
  issue_id uuid,
  city_id uuid,
  category_id uuid,
  department_id uuid,
  title text,
  status public.issue_status,
  created_at timestamptz,
  resolved_at timestamptz,
  is_individual boolean,
  latitude double precision,
  longitude double precision,
  distance_meters double precision,
  location_name text,
  locality text,
  supporter_count integer,
  report_count integer,
  total_people_affected integer,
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
  v_point extensions.geography;
  v_city_id uuid;
  v_radius double precision;
  v_blur_decimals integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  if not coalesce(p_latitude >= -90 and p_latitude <= 90, false)
     or not coalesce(p_longitude >= -180 and p_longitude <= 180, false) then
    raise exception 'ERR_INVALID_COORDINATES';
  end if;

  v_radius := least(greatest(coalesce(p_radius_meters, 3000), 100), 25000);

  select coalesce((s.value #>> '{}')::integer, 2)
  into v_blur_decimals
  from public.settings s
  where s.key = 'privacy_blur_decimals';
  v_blur_decimals := coalesce(v_blur_decimals, 2);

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
      i.id as cand_id,
      i.city_id as cand_city_id,
      i.category_id as cand_category_id,
      i.department_id as cand_department_id,
      i.title as cand_title,
      i.status as cand_status,
      i.created_at as cand_created_at,
      i.resolved_at as cand_resolved_at,
      c.is_individual as cand_is_individual,
      i.location as cand_location,
      i.location_name as cand_location_name,
      i.locality as cand_locality,
      i.created_by as cand_created_by,
      extensions.st_distance(i.location, v_point)::double precision as raw_dist
    from public.issues i
    join public.categories c on c.id = i.category_id
    where i.city_id = v_city_id
      and (p_category_id is null or i.category_id = p_category_id)
      and c.is_active = true
      and i.status in (
        'reported'::public.issue_status,
        'verified'::public.issue_status,
        'assigned'::public.issue_status,
        'in_progress'::public.issue_status,
        'resolved'::public.issue_status
      )
      and extensions.st_dwithin(i.location, v_point, v_radius)
  ),
  agg as (
    select
      r.issue_id as agg_id,
      count(*)::integer as agg_report_count,
      count(*) filter (where r.kind = 'support')::integer as agg_supporter_count,
      coalesce(sum(r.people_affected), 0)::integer as agg_people,
      coalesce(bool_or(r.user_id = v_user_id and r.kind = 'support'), false) as agg_supported
    from public.reports r
    where r.issue_id in (select c.cand_id from candidates c)
    group by r.issue_id
  )
  select
    cand.cand_id as issue_id,
    cand.cand_city_id as city_id,
    cand.cand_category_id as category_id,
    cand.cand_department_id as department_id,
    cand.cand_title as title,
    cand.cand_status as status,
    cand.cand_created_at as created_at,
    cand.cand_resolved_at as resolved_at,
    cand.cand_is_individual as is_individual,
    case
      when cand.cand_is_individual then
        round(extensions.st_y(cand.cand_location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_y(cand.cand_location::extensions.geometry)::double precision
    end as latitude,
    case
      when cand.cand_is_individual then
        round(extensions.st_x(cand.cand_location::extensions.geometry)::numeric, v_blur_decimals)::double precision
      else extensions.st_x(cand.cand_location::extensions.geometry)::double precision
    end as longitude,
    case
      when cand.cand_is_individual then null::double precision
      else round(cand.raw_dist::numeric, 1)::double precision
    end as distance_meters,
    case
      when cand.cand_is_individual then null::text
      else cand.cand_location_name
    end as location_name,
    case
      when cand.cand_is_individual then null::text
      else cand.cand_locality
    end as locality,
    coalesce(agg.agg_supporter_count, 0)::integer as supporter_count,
    coalesce(agg.agg_report_count, 0)::integer as report_count,
    coalesce(agg.agg_people, 0)::integer as total_people_affected,
    coalesce(agg.agg_supported, false) as already_supported,
    (cand.cand_created_by = v_user_id) as is_own_issue
  from candidates cand
  left join agg on agg.agg_id = cand.cand_id
  order by cand.raw_dist asc, cand.cand_created_at desc
  limit 100;
end;
$$;

revoke all on function public.get_nearby_issues(double precision, double precision, double precision, uuid) from public, anon;
grant execute on function public.get_nearby_issues(double precision, double precision, double precision, uuid) to authenticated;

create or replace function public.get_issue_citizen_detail(p_issue_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_allowed boolean;
  v_history jsonb;
  v_media jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  select (
    public.is_admin()
    or public.authority_can_access_issue(p_issue_id)
    or public.issue_is_non_individual(p_issue_id)
    or exists (
      select 1 from public.reports r
      where r.issue_id = p_issue_id and r.user_id = v_user_id
    )
  ) into v_allowed;

  if not coalesce(v_allowed, false) then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sh.id,
        'from_status', sh.from_status,
        'to_status', sh.to_status,
        'note', sh.note,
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
    'status_history', v_history,
    'media', v_media
  );
end;
$$;

revoke all on function public.get_issue_citizen_detail(uuid) from public, anon;
grant execute on function public.get_issue_citizen_detail(uuid) to authenticated;

-- 8. Secured Issue Workflow RPC (Authority & Admin)
create or replace function public.transition_issue_status(
  p_issue_id uuid,
  p_to_status public.issue_status,
  p_note text default null,
  p_media jsonb default '[]'::jsonb,
  p_assign_to_self boolean default false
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
  v_can_resolve boolean := false;
  v_can_reject boolean := false;
  v_issue record;
  v_note text;
  v_max_image_kb integer;
  v_media_arr jsonb;
  v_item jsonb;
  v_storage_path text;
  v_obj_meta jsonb;
  v_mime text;
  v_size bigint;
  v_validated_media jsonb := '[]'::jsonb;
  v_has_resolution_photo boolean := false;
  v_next_assigned_to uuid;
  v_next_verified_at timestamptz;
  v_next_assigned_at timestamptz;
  v_next_in_progress_at timestamptz;
  v_next_resolved_at timestamptz;
  v_next_resolution_note text;
  v_next_rejection_reason text;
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

  if v_issue.status = p_to_status then
    raise exception 'ERR_INVALID_STATUS_TRANSITION';
  end if;

  if v_is_authority and not v_is_admin then
    select
      coalesce(bool_or(aa.can_verify), false),
      coalesce(bool_or(aa.can_resolve), false),
      coalesce(bool_or(aa.can_reject), false)
    into v_can_verify, v_can_resolve, v_can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    where aa.user_id = v_user_id
      and aa.city_id = v_issue.city_id
      and aa.department_id = v_issue.department_id
      and aa.is_active = true
      and d.is_active = true;
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');

  -- Validate resolution photos if supplied
  v_media_arr := coalesce(p_media, '[]'::jsonb);
  if jsonb_typeof(v_media_arr) <> 'array' then
    raise exception 'ERR_INVALID_MEDIA';
  end if;

  for v_item in select * from jsonb_array_elements(v_media_arr)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'ERR_INVALID_MEDIA';
    end if;

    v_storage_path := btrim(coalesce(v_item ->> 'storage_path', ''));
    if v_storage_path = ''
       or position('..' in v_storage_path) > 0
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

    v_validated_media := v_validated_media || jsonb_build_array(
      jsonb_build_object('storage_path', v_storage_path)
    );
  end loop;

  v_next_assigned_to := v_issue.assigned_to;
  v_next_verified_at := v_issue.verified_at;
  v_next_assigned_at := v_issue.assigned_at;
  v_next_in_progress_at := v_issue.in_progress_at;
  v_next_resolved_at := v_issue.resolved_at;
  v_next_resolution_note := v_issue.resolution_note;
  v_next_rejection_reason := v_issue.rejection_reason;

  if p_to_status = 'verified'::public.issue_status then
    if v_issue.status = 'reported'::public.issue_status then
      if not (v_is_admin or v_can_verify) then
        raise exception 'ERR_FORBIDDEN';
      end if;
      v_next_verified_at := coalesce(v_issue.verified_at, now());
    elsif v_issue.status in ('resolved'::public.issue_status, 'rejected'::public.issue_status) then
      if not v_is_admin then
        raise exception 'ERR_FORBIDDEN';
      end if;
      if v_note is null then
        raise exception 'ERR_REOPEN_REASON_REQUIRED';
      end if;
      v_next_verified_at := coalesce(v_issue.verified_at, now());
      v_next_resolved_at := null;
    else
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;

  elsif p_to_status = 'assigned'::public.issue_status then
    if v_issue.status not in ('reported'::public.issue_status, 'verified'::public.issue_status) then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_verify) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_issue.department_id is null then
      raise exception 'ERR_DEPARTMENT_REQUIRED';
    end if;
    v_next_verified_at := coalesce(v_issue.verified_at, now());
    v_next_assigned_at := coalesce(v_issue.assigned_at, now());
    if p_assign_to_self and v_is_authority and not v_is_admin then
      v_next_assigned_to := v_user_id;
    end if;

  elsif p_to_status = 'in_progress'::public.issue_status then
    if v_issue.status <> 'assigned'::public.issue_status then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    v_next_in_progress_at := coalesce(v_issue.in_progress_at, now());
    if p_assign_to_self and v_is_authority and not v_is_admin and v_issue.assigned_to is null then
      v_next_assigned_to := v_user_id;
    end if;

  elsif p_to_status = 'resolved'::public.issue_status then
    if v_issue.status <> 'in_progress'::public.issue_status then
      raise exception 'ERR_INVALID_STATUS_TRANSITION';
    end if;
    if not (v_is_admin or v_can_resolve) then
      raise exception 'ERR_FORBIDDEN';
    end if;
    if v_note is null then
      raise exception 'ERR_RESOLUTION_NOTE_REQUIRED';
    end if;

    v_has_resolution_photo := jsonb_array_length(v_validated_media) >= 1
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

    v_next_resolution_note := v_note;
    v_next_resolved_at := now();

  elsif p_to_status = 'rejected'::public.issue_status then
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
    v_next_rejection_reason := v_note;

  else
    raise exception 'ERR_INVALID_STATUS_TRANSITION';
  end if;

  update public.issues
  set
    status = p_to_status,
    assigned_to = v_next_assigned_to,
    verified_at = v_next_verified_at,
    assigned_at = v_next_assigned_at,
    in_progress_at = v_next_in_progress_at,
    resolved_at = v_next_resolved_at,
    resolution_note = v_next_resolution_note,
    rejection_reason = v_next_rejection_reason
  where id = p_issue_id;

  insert into public.media (
    issue_id,
    report_id,
    uploaded_by,
    purpose,
    media_type,
    storage_path
  )
  select
    p_issue_id,
    null,
    v_user_id,
    'resolution'::public.media_purpose,
    'photo'::public.media_type,
    m ->> 'storage_path'
  from jsonb_array_elements(v_validated_media) as m;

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
    p_to_status,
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
    'transition_issue_status',
    'issue',
    p_issue_id,
    jsonb_build_object(
      'from_status', v_issue.status::text,
      'to_status', p_to_status::text,
      'note', v_note
    )
  );

  insert into public.notifications (user_id, issue_id, type)
  select distinct r.user_id, p_issue_id, p_to_status::text
  from public.reports r
  where r.issue_id = p_issue_id;

  return query
  select
    p_issue_id,
    v_issue.status,
    p_to_status,
    v_issue.department_id,
    v_next_assigned_to,
    v_next_verified_at,
    v_next_assigned_at,
    v_next_in_progress_at,
    v_next_resolved_at;
end;
$$;

revoke all on function public.transition_issue_status(uuid, public.issue_status, text, jsonb, boolean) from public, anon;
grant execute on function public.transition_issue_status(uuid, public.issue_status, text, jsonb, boolean) to authenticated;

-- 9. Authority Portal read RPCs (strict department + city isolation, zero citizen PII)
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
      aa.city_id,
      aa.department_id,
      bool_or(aa.can_verify) as can_verify,
      bool_or(aa.can_resolve) as can_resolve,
      bool_or(aa.can_reject) as can_reject
    from public.authority_assignments aa
    join public.departments d on d.id = aa.department_id
    where aa.user_id = v_user_id
      and aa.is_active = true
      and d.is_active = true
    group by aa.city_id, aa.department_id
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
  join my_assignments ma on ma.city_id = i.city_id and ma.department_id = i.department_id
  left join agg on agg.agg_issue_id = i.id
  where i.assigned_to is null or i.assigned_to = v_user_id
  order by i.created_at desc;
end;
$$;

revoke all on function public.authority_list_issues() from public, anon;
grant execute on function public.authority_list_issues() to authenticated;

create or replace function public.authority_get_issue_reports(p_issue_id uuid)
returns table (
  report_id uuid,
  kind public.report_kind,
  description text,
  urgency smallint,
  people_affected integer,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  if not (public.is_admin() or public.authority_can_access_issue(p_issue_id)) then
    raise exception 'ERR_FORBIDDEN';
  end if;

  return query
  select
    r.id as report_id,
    r.kind,
    r.description,
    r.urgency,
    r.people_affected,
    r.created_at
  from public.reports r
  where r.issue_id = p_issue_id
  order by r.created_at asc;
end;
$$;

revoke all on function public.authority_get_issue_reports(uuid) from public, anon;
grant execute on function public.authority_get_issue_reports(uuid) to authenticated;

-- 10. Admin Portal Management RPCs (is_admin() strictly enforced; zero secrets returned)
create or replace function public.admin_list_accounts()
returns table (
  id uuid,
  email text,
  full_name text,
  phone text,
  role public.user_role,
  is_active boolean,
  language public.language_code,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  return query
  select
    p.id,
    u.email::text,
    p.full_name,
    p.phone,
    p.role,
    p.is_active,
    p.language,
    p.created_at
  from public.profiles p
  left join auth.users u on u.id = p.id
  order by p.created_at desc;
end;
$$;

revoke all on function public.admin_list_accounts() from public, anon;
grant execute on function public.admin_list_accounts() to authenticated;

create or replace function public.admin_update_account(
  p_user_id uuid,
  p_role public.user_role default null,
  p_is_active boolean default null,
  p_full_name text default null,
  p_phone text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_target public.profiles;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select * into v_target
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  if p_user_id = v_admin_id and (
    (p_is_active is not null and p_is_active = false)
    or (p_role is not null and p_role <> 'admin'::public.user_role)
  ) then
    raise exception 'ERR_CANNOT_MODIFY_SELF';
  end if;

  update public.profiles
  set
    role = coalesce(p_role, role),
    is_active = coalesce(p_is_active, is_active),
    full_name = case when p_full_name is not null then nullif(btrim(p_full_name), '') else full_name end,
    phone = case when p_phone is not null then nullif(btrim(p_phone), '') else phone end
  where id = p_user_id;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_update_account',
    'profile',
    p_user_id,
    jsonb_build_object(
      'role', coalesce(p_role, v_target.role)::text,
      'is_active', coalesce(p_is_active, v_target.is_active)
    )
  );
end;
$$;

revoke all on function public.admin_update_account(uuid, public.user_role, boolean, text, text) from public, anon;
grant execute on function public.admin_update_account(uuid, public.user_role, boolean, text, text) to authenticated;

create or replace function public.admin_upsert_authority_assignment(
  p_user_id uuid,
  p_department_id uuid,
  p_city_id uuid,
  p_can_verify boolean default true,
  p_can_resolve boolean default true,
  p_can_reject boolean default false,
  p_is_active boolean default true,
  p_promote_if_citizen boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_role public.user_role;
  v_assignment_id uuid;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  if v_role = 'admin'::public.user_role then
    raise exception 'ERR_CANNOT_DEMOTE_ADMIN';
  end if;

  if v_role = 'citizen'::public.user_role then
    if not p_promote_if_citizen then
      raise exception 'ERR_NOT_AUTHORITY_ROLE';
    end if;
    update public.profiles
    set role = 'authority'::public.user_role
    where id = p_user_id;
  end if;

  if not exists (select 1 from public.departments d where d.id = p_department_id) then
    raise exception 'ERR_INVALID_DEPARTMENT';
  end if;
  if not exists (select 1 from public.cities c where c.id = p_city_id) then
    raise exception 'ERR_INVALID_CITY';
  end if;

  insert into public.authority_assignments (
    user_id,
    department_id,
    city_id,
    can_verify,
    can_resolve,
    can_reject,
    is_active,
    created_by,
    updated_at
  )
  values (
    p_user_id,
    p_department_id,
    p_city_id,
    coalesce(p_can_verify, true),
    coalesce(p_can_resolve, true),
    coalesce(p_can_reject, false),
    coalesce(p_is_active, true),
    v_admin_id,
    now()
  )
  on conflict (user_id, department_id, city_id) do update set
    can_verify = excluded.can_verify,
    can_resolve = excluded.can_resolve,
    can_reject = excluded.can_reject,
    is_active = excluded.is_active,
    updated_at = now()
  returning id into v_assignment_id;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_upsert_authority_assignment',
    'authority_assignment',
    v_assignment_id,
    jsonb_build_object(
      'user_id', p_user_id,
      'department_id', p_department_id,
      'city_id', p_city_id,
      'is_active', coalesce(p_is_active, true)
    )
  );

  return v_assignment_id;
end;
$$;

revoke all on function public.admin_upsert_authority_assignment(uuid, uuid, uuid, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_upsert_authority_assignment(uuid, uuid, uuid, boolean, boolean, boolean, boolean, boolean) to authenticated;

create or replace function public.admin_provision_authority_by_email(
  p_email text,
  p_department_id uuid,
  p_city_id uuid,
  p_can_verify boolean default true,
  p_can_resolve boolean default true,
  p_can_reject boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select u.id into v_user_id
  from auth.users u
  where lower(u.email) = lower(btrim(coalesce(p_email, '')))
  limit 1;

  if v_user_id is null then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  return public.admin_upsert_authority_assignment(
    p_user_id => v_user_id,
    p_department_id => p_department_id,
    p_city_id => p_city_id,
    p_can_verify => p_can_verify,
    p_can_resolve => p_can_resolve,
    p_can_reject => p_can_reject,
    p_is_active => true,
    p_promote_if_citizen => true
  );
end;
$$;

revoke all on function public.admin_provision_authority_by_email(text, uuid, uuid, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_provision_authority_by_email(text, uuid, uuid, boolean, boolean, boolean) to authenticated;

create or replace function public.admin_assign_issue(
  p_issue_id uuid,
  p_department_id uuid default null,
  p_assigned_to uuid default null,
  p_severity_override smallint default null,
  p_due_at timestamptz default null,
  p_advance_to_assigned boolean default false,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_issue public.issues;
  v_target_dept uuid;
  v_next_status public.issue_status;
  v_note text;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select * into v_issue
  from public.issues i
  where i.id = p_issue_id
  for update;

  if not found then
    raise exception 'ERR_ISSUE_NOT_FOUND';
  end if;

  v_target_dept := coalesce(p_department_id, v_issue.department_id);

  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.is_active = true
  ) then
    raise exception 'ERR_INVALID_DEPARTMENT';
  end if;

  if p_assigned_to is not null then
    if v_target_dept is null then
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
        and aa.city_id = v_issue.city_id
        and aa.department_id = v_target_dept
    ) then
      raise exception 'ERR_INVALID_AUTHORITY_ASSIGNEE';
    end if;
  end if;

  if p_severity_override is not null and p_severity_override not between 1 and 5 then
    raise exception 'ERR_INVALID_SEVERITY';
  end if;

  v_next_status := v_issue.status;
  if p_advance_to_assigned and v_target_dept is not null and v_issue.status in ('reported'::public.issue_status, 'verified'::public.issue_status) then
    v_next_status := 'assigned'::public.issue_status;
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');

  update public.issues
  set
    department_id = p_department_id,
    assigned_to = p_assigned_to,
    assigned_at = case when p_department_id is not null or p_assigned_to is not null then coalesce(assigned_at, now()) else assigned_at end,
    severity_override = p_severity_override,
    due_at = coalesce(p_due_at, due_at),
    status = v_next_status,
    verified_at = case when v_next_status = 'assigned'::public.issue_status then coalesce(verified_at, now()) else verified_at end
  where id = p_issue_id;

  if v_next_status <> v_issue.status then
    insert into public.status_history (issue_id, from_status, to_status, changed_by, note)
    values (p_issue_id, v_issue.status, v_next_status, v_admin_id, v_note);

    insert into public.notifications (user_id, issue_id, type)
    select distinct r.user_id, p_issue_id, v_next_status::text
    from public.reports r
    where r.issue_id = p_issue_id;
  end if;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_assign_issue',
    'issue',
    p_issue_id,
    jsonb_build_object(
      'department_id', p_department_id,
      'assigned_to', p_assigned_to,
      'severity_override', p_severity_override,
      'status', v_next_status::text
    )
  );
end;
$$;

revoke all on function public.admin_assign_issue(uuid, uuid, uuid, smallint, timestamptz, boolean, text) from public, anon;
grant execute on function public.admin_assign_issue(uuid, uuid, uuid, smallint, timestamptz, boolean, text) to authenticated;
