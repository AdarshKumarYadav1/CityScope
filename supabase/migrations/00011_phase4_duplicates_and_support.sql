-- Phase 4: Duplicate issue detection (find_similar_issues) & unified report/support submission (submit_report)

-- Partial index to speed up duplicate candidate lookup on active issues within a city & category
create index if not exists idx_issues_active_city_category
  on public.issues (city_id, category_id)
  where status in ('reported', 'verified', 'assigned', 'in_progress');

-- 1. Duplicate Detection RPC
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
  -- 1. Reject unauthenticated and anonymous calls
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  -- 2. Validate coordinates (reject NULL, NaN, Infinity, out-of-range)
  if not coalesce(p_latitude >= -90 and p_latitude <= 90, false)
     or not coalesce(p_longitude >= -180 and p_longitude <= 180, false) then
    raise exception 'ERR_INVALID_COORDINATES';
  end if;

  -- 3. Validate active category
  if p_category_id is null or not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.is_active = true
  ) then
    raise exception 'ERR_INVALID_CATEGORY';
  end if;

  -- 4. Load duplicate detection & geocode settings (no silent defaults)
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

  -- 5. Derive city from active bounds (nearest center if overlapping)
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

  -- 6. Read submitted locality from non-expired geocode_cache (never from client)
  v_cache_key := public.geocode_cache_key(p_latitude, p_longitude);
  select nullif(btrim(coalesce(gc.response ->> 'locality', '')), '')
  into v_submitted_locality
  from public.geocode_cache gc
  where gc.key = v_cache_key
    and gc.created_at >= now() - ((v_cache_ttl_hours::text || ' hours')::interval);

  v_title := btrim(coalesce(p_title, ''));

  -- 7. Return nearby active issues in the same city & category, applying individual-category privacy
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

revoke all on function public.find_similar_issues(uuid, double precision, double precision, text) from public, anon;
grant execute on function public.find_similar_issues(uuid, double precision, double precision, text) to authenticated;

-- 2. Unified Transactional Report Submission & Community Support RPC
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
  -- 1. Caller identity (reject unauthenticated & anonymous calls)
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  -- 2. Load required settings (fail loudly if missing)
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

  -- 3. Validate optional description
  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > v_desc_max then
    raise exception 'ERR_DESCRIPTION_TOO_LONG';
  end if;

  -- 4. Validate media attachments (atomic: fails before any row insert)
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

  -- 5. Branch on Scenario 1 (new issue) vs Scenario 2 (support existing issue)
  if p_issue_id is null then
    -- Scenario 1: Create new issue + original report + media + initial status_history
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
    -- Scenario 2: Support an existing active issue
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

    -- Lock the issue row to prevent races on status transitions and duplicate support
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

  -- 6. Insert validated media rows (if any) for the newly created report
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

  -- 7. Derive current report_count, supporter_count, and total_people_affected from reports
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

revoke all on function public.submit_report(uuid, uuid, text, text, double precision, double precision, smallint, integer, jsonb) from public, anon;
grant execute on function public.submit_report(uuid, uuid, text, text, double precision, double precision, smallint, integer, jsonb) to authenticated;

-- 3. Preserve submit_new_issue as a backward-compatible wrapper around submit_report
create or replace function public.submit_new_issue(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_latitude double precision,
  p_longitude double precision,
  p_urgency smallint,
  p_people_affected integer default 1,
  p_media jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_issue_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  if p_people_affected is null then
    raise exception 'ERR_INVALID_PEOPLE_AFFECTED';
  end if;

  select r.issue_id
  into v_issue_id
  from public.submit_report(
    p_issue_id => null,
    p_category_id => p_category_id,
    p_title => p_title,
    p_description => p_description,
    p_latitude => p_latitude,
    p_longitude => p_longitude,
    p_urgency => p_urgency,
    p_people_affected => p_people_affected,
    p_media => p_media
  ) as r;

  return v_issue_id;
end;
$$;

revoke all on function public.submit_new_issue(uuid, text, text, double precision, double precision, smallint, integer, jsonb) from public, anon;
grant execute on function public.submit_new_issue(uuid, text, text, double precision, double precision, smallint, integer, jsonb) to authenticated;
