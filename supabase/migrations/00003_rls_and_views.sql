-- Enable Row Level Security on every table
alter table public.cities enable row level security;
alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.categories enable row level security;
alter table public.issues enable row level security;
alter table public.reports enable row level security;
alter table public.media enable row level security;
alter table public.status_history enable row level security;
alter table public.notifications enable row level security;
alter table public.settings enable row level security;
alter table public.geocode_cache enable row level security;

-- Explicit privilege revocations (no anon access to any public table)
revoke all on
  public.cities,
  public.profiles,
  public.departments,
  public.categories,
  public.issues,
  public.reports,
  public.media,
  public.status_history,
  public.notifications,
  public.settings,
  public.geocode_cache
from anon;

-- Revoke direct write privileges from authenticated on function-managed tables
-- Note: issues keeps UPDATE for authenticated so admins (who use the authenticated role)
-- can update issues via the issues_update_admin RLS policy.
revoke insert, delete on public.issues from authenticated;
revoke insert, update, delete on
  public.reports,
  public.media,
  public.status_history,
  public.geocode_cache,
  public.notifications
from authenticated;
revoke select on public.geocode_cache from authenticated;

-- Helper function: is_admin()
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Helper function: issue_is_non_individual(uuid)
-- Runs as security definer so media and storage policies can check an issue's
-- category without requiring direct SELECT access on public.issues.
create or replace function public.issue_is_non_individual(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.issues i
    join public.categories c on c.id = i.category_id
    where i.id = p_issue_id
      and c.is_individual = false
  );
$$;

revoke execute on function public.issue_is_non_individual(uuid) from public, anon;
grant execute on function public.issue_is_non_individual(uuid) to authenticated;

-- profiles policies & column-level update restriction
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke update on public.profiles from authenticated;
grant update (full_name, language) on public.profiles to authenticated;

-- cities, categories, departments, settings: authenticated read, admin write
create policy "cities_select_authenticated"
  on public.cities for select
  to authenticated
  using (true);

create policy "cities_admin_all"
  on public.cities for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "categories_select_authenticated"
  on public.categories for select
  to authenticated
  using (true);

create policy "categories_admin_all"
  on public.categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "departments_select_authenticated"
  on public.departments for select
  to authenticated
  using (true);

create policy "departments_admin_all"
  on public.departments for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "settings_select_authenticated"
  on public.settings for select
  to authenticated
  using (true);

create policy "settings_admin_all"
  on public.settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- issues base table: creator or admin can read; only admin can update; no direct insert/delete
create policy "issues_select_creator_or_admin"
  on public.issues for select
  to authenticated
  using (created_by = auth.uid() or public.is_admin());

create policy "issues_update_admin"
  on public.issues for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- issues_public view
-- Deliberately runs with owner privileges (default security definer view behavior)
-- so authenticated users can read aggregated/blurred public issue data without
-- exposing created_by or granting direct SELECT on public.issues.
create or replace view public.issues_public as
select
  i.id,
  i.city_id,
  i.category_id,
  i.title,
  i.status,
  case
    when c.is_individual then round(
      extensions.st_y(i.location::extensions.geometry)::numeric,
      coalesce((select (value)::int from public.settings where key = 'privacy_blur_decimals'), 2)
    )::double precision
    else extensions.st_y(i.location::extensions.geometry)::double precision
  end as latitude,
  case
    when c.is_individual then round(
      extensions.st_x(i.location::extensions.geometry)::numeric,
      coalesce((select (value)::int from public.settings where key = 'privacy_blur_decimals'), 2)
    )::double precision
    else extensions.st_x(i.location::extensions.geometry)::double precision
  end as longitude,
  case
    when c.is_individual then null
    else i.location_name
  end as location_name,
  i.locality,
  i.created_at,
  i.resolved_at,
  coalesce(r_agg.report_count, 0) as report_count,
  coalesce(r_agg.total_people_affected, 0) as total_people_affected,
  c.is_individual
from public.issues i
join public.categories c on c.id = i.category_id
left join (
  select
    issue_id,
    count(*)::int as report_count,
    sum(people_affected)::int as total_people_affected
  from public.reports
  group by issue_id
) r_agg on r_agg.issue_id = i.id;

revoke all on public.issues_public from anon, public;
grant select on public.issues_public to authenticated;

-- reports: user reads own, admin reads all
create policy "reports_select_own_or_admin"
  on public.reports for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- media: uploader, admin, or any authenticated user for non-individual categories
create policy "media_select_policy"
  on public.media for select
  to authenticated
  using (
    uploaded_by = auth.uid()
    or public.is_admin()
    or public.issue_is_non_individual(media.issue_id)
  );

-- notifications: user reads own only, updates only read_at on own
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant update (read_at) on public.notifications to authenticated;

-- status_history: admins only
create policy "status_history_select_admin"
  on public.status_history for select
  to authenticated
  using (public.is_admin());

-- geocode_cache: no client access at all (RLS enabled, no policies, all privileges revoked)
