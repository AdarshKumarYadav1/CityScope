-- Phase 3 settings, geocode cache key helper, and atomic rate-limiter

-- 1. New settings & merged geocode fields (mirrored in seed.sql)
insert into public.settings (key, value, description)
values
  (
    'report_limits',
    '{"title_max_length": 120, "description_max_length": 1000, "max_media_per_report": 1}'::jsonb,
    'Character and attachment limits for citizen issue reports'
  ),
  (
    'people_affected_options',
    '[1, 5, 10, 25, 50, 100]'::jsonb,
    'Allowed discrete options for the people affected selector'
  )
on conflict (key) do update set
  value = excluded.value,
  description = excluded.description,
  updated_at = now();

insert into public.settings (key, value, description)
values (
  'geocode',
  '{"min_interval_ms": 1000, "cache_decimals": 4, "max_wait_ms": 5000, "locality_fields": ["neighbourhood", "suburb", "residential", "quarter", "village", "town"]}'::jsonb,
  'Geocoding rate limit interval, cache precision, max queue wait, and locality extraction order'
)
on conflict (key) do update set
  value = public.settings.value || '{"max_wait_ms": 5000, "locality_fields": ["neighbourhood", "suburb", "residential", "quarter", "village", "town"]}'::jsonb,
  description = 'Geocoding rate limit interval, cache precision, max queue wait, and locality extraction order',
  updated_at = now();

-- 2. Shared cache-key function used by both Edge Function and submit_new_issue
create or replace function public.geocode_cache_key(
  p_latitude double precision,
  p_longitude double precision
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select coalesce((select (value ->> 'cache_decimals')::int from public.settings where key = 'geocode'), 4) as d
  )
  select
    (round(p_latitude::numeric, cfg.d) + 0)::text
    || ','
    || (round(p_longitude::numeric, cfg.d) + 0)::text
  from cfg;
$$;

revoke all on function public.geocode_cache_key(double precision, double precision) from public, anon;
grant execute on function public.geocode_cache_key(double precision, double precision) to authenticated, service_role;

-- 3. Single-row atomic rate-limiter table (needed because Edge Functions are stateless
-- and can execute concurrently across multiple instances).
create table public.geocode_rate_limit (
  id smallint primary key default 1 check (id = 1),
  next_allowed_at timestamptz not null default clock_timestamp()
);

insert into public.geocode_rate_limit (id, next_allowed_at)
values (1, clock_timestamp())
on conflict (id) do nothing;

alter table public.geocode_rate_limit enable row level security;
revoke all on public.geocode_rate_limit from public, anon, authenticated;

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
    coalesce((value ->> 'min_interval_ms')::int, 1000),
    coalesce((value ->> 'max_wait_ms')::int, 5000)
  into v_min_interval_ms, v_max_wait_ms
  from public.settings
  where key = 'geocode';

  v_min_interval_ms := coalesce(v_min_interval_ms, 1000);
  v_max_wait_ms := coalesce(v_max_wait_ms, 5000);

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

revoke all on function public.reserve_geocode_slot() from public, anon, authenticated;
grant execute on function public.reserve_geocode_slot() to service_role;
