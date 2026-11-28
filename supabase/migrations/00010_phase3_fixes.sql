-- Phase 3 corrective fixes:
-- 1. Add geocode.cache_ttl_hours = 48 (LocationIQ free-tier 48h cache limit)
-- 2. Remove silent defaults in geocode_cache_key, reserve_geocode_slot, and submit_new_issue (fail loudly with ERR_SETTINGS_MISSING)
-- 3. Enforce 48h cache expiry in submit_new_issue

insert into public.settings (key, value, description)
values (
  'geocode',
  '{"min_interval_ms": 1000, "cache_decimals": 4, "max_wait_ms": 5000, "cache_ttl_hours": 48, "locality_fields": ["neighbourhood", "suburb", "residential", "quarter", "village", "town"]}'::jsonb,
  'Geocoding rate limit interval, cache precision, max queue wait, cache TTL hours, and locality extraction order'
)
on conflict (key) do update set
  value = public.settings.value || '{"cache_ttl_hours": 48}'::jsonb,
  description = 'Geocoding rate limit interval, cache precision, max queue wait, cache TTL hours, and locality extraction order',
  updated_at = now();

create or replace function public.geocode_cache_key(
  p_latitude double precision,
  p_longitude double precision
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_decimals int;
begin
  select (value ->> 'cache_decimals')::int
  into v_decimals
  from public.settings
  where key = 'geocode';

  if v_decimals is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  return (round(p_latitude::numeric, v_decimals) + 0)::text
    || ','
    || (round(p_longitude::numeric, v_decimals) + 0)::text;
end;
$$;

create or replace function public.reserve_geocode_slot()
returns table (
  wait_ms integer,
  slot_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min_interval_ms int;
  v_max_wait_ms int;
  v_next timestamptz;
  v_now timestamptz;
  v_slot timestamptz;
  v_wait_ms int;
begin
  select
    (value ->> 'min_interval_ms')::int,
    (value ->> 'max_wait_ms')::int
  into v_min_interval_ms, v_max_wait_ms
  from public.settings
  where key = 'geocode';

  if v_min_interval_ms is null or v_max_wait_ms is null then
    raise exception 'ERR_SETTINGS_MISSING';
  end if;

  select r.next_allowed_at
  into v_next
  from public.geocode_rate_limit r
  where r.id = 1
  for update;

  v_now := clock_timestamp();
  v_slot := greatest(v_now, v_next);
  v_wait_ms := greatest(0, ceil(extract(epoch from (v_slot - v_now)) * 1000))::int;

  if v_wait_ms > v_max_wait_ms then
    return query select v_wait_ms, null::timestamptz;
    return;
  end if;

  -- Add 50ms cushion for RPC roundtrip / timer jitter so consecutive upstream
  -- calls are strictly >= min_interval_ms apart even under concurrency.
  update public.geocode_rate_limit
  set next_allowed_at = v_slot + (((v_min_interval_ms + 50)::text || ' milliseconds')::interval)
  where id = 1;

  return query select v_wait_ms, v_slot;
end;
$$;

create or replace function public.submit_new_issue(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_latitude double precision,
  p_longitude double precision,
  p_urgency smallint,
  p_people_affected int default 1,
  p_media jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_title text;
  v_description text;
  v_title_max int;
  v_desc_max int;
  v_max_media int;
  v_max_image_kb int;
  v_max_video_mb int;
  v_cache_ttl_hours int;
  v_people_opts jsonb;
  v_city_id uuid;
  v_point extensions.geography;
  v_cache_key text;
  v_cache_resp jsonb;
  v_location_name text;
  v_locality text;
  v_media_arr jsonb;
  v_media_count int;
  v_item jsonb;
  v_storage_path text;
  v_obj_meta jsonb;
  v_mime text;
  v_size bigint;
  v_media_type public.media_type;
  v_issue_id uuid;
  v_report_id uuid;
  v_validated_media jsonb := '[]'::jsonb;
begin
  -- 1. Caller identity
  v_user_id := auth.uid();
  if v_user_id is null or not exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;

  -- 2. Coordinates
  if p_latitude is null or p_longitude is null
     or p_latitude < -90 or p_latitude > 90
     or p_longitude < -180 or p_longitude > 180 then
    raise exception 'ERR_INVALID_COORDINATES';
  end if;

  -- 3. Category
  if p_category_id is null or not exists (
    select 1 from public.categories where id = p_category_id and is_active = true
  ) then
    raise exception 'ERR_INVALID_CATEGORY';
  end if;

  -- 4. Load required settings (no silent defaults)
  select
    (value ->> 'title_max_length')::int,
    (value ->> 'description_max_length')::int,
    (value ->> 'max_media_per_report')::int
  into v_title_max, v_desc_max, v_max_media
  from public.settings
  where key = 'report_limits';

  select
    (value ->> 'max_image_kb')::int,
    (value ->> 'max_video_mb')::int
  into v_max_image_kb, v_max_video_mb
  from public.settings
  where key = 'media_limits';

  select value into v_people_opts
  from public.settings
  where key = 'people_affected_options';

  select (value ->> 'cache_ttl_hours')::int
  into v_cache_ttl_hours
  from public.settings
  where key = 'geocode';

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

  -- 5. Title & description
  v_title := btrim(coalesce(p_title, ''));
  if v_title = '' then
    raise exception 'ERR_TITLE_REQUIRED';
  end if;
  if char_length(v_title) > v_title_max then
    raise exception 'ERR_TITLE_TOO_LONG';
  end if;

  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > v_desc_max then
    raise exception 'ERR_DESCRIPTION_TOO_LONG';
  end if;

  -- 6. Urgency & people affected
  if p_urgency is null or p_urgency not between 1 and 3 then
    raise exception 'ERR_INVALID_URGENCY';
  end if;

  if p_people_affected is null or not exists (
    select 1
    from jsonb_array_elements_text(v_people_opts) as opt(val)
    where opt.val::int = p_people_affected
  ) then
    raise exception 'ERR_INVALID_PEOPLE_AFFECTED';
  end if;

  -- 7. Derive city from active bounds (nearest center if overlapping)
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

  -- 8. Validate media attachments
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

  -- 9. Read location_name & locality from non-expired geocode_cache (never from client)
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

  -- 10. Insert issue, original report, media rows, and initial status_history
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
  returning id into v_issue_id;

  insert into public.reports (
    issue_id,
    user_id,
    kind,
    description,
    urgency,
    people_affected
  )
  values (
    v_issue_id,
    v_user_id,
    'original'::public.report_kind,
    v_description,
    p_urgency,
    p_people_affected
  )
  returning id into v_report_id;

  insert into public.media (
    issue_id,
    report_id,
    uploaded_by,
    purpose,
    media_type,
    storage_path
  )
  select
    v_issue_id,
    v_report_id,
    v_user_id,
    'report'::public.media_purpose,
    (m ->> 'media_type')::public.media_type,
    m ->> 'storage_path'
  from jsonb_array_elements(v_validated_media) as m;

  insert into public.status_history (
    issue_id,
    from_status,
    to_status,
    changed_by
  )
  values (
    v_issue_id,
    null,
    'reported'::public.issue_status,
    v_user_id
  );

  return v_issue_id;
end;
$$;
