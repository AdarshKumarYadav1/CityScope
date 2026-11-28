-- Core tables

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_hi text not null,
  center extensions.geography(Point, 4326) not null,
  bounds_south double precision,
  bounds_west double precision,
  bounds_north double precision,
  bounds_east double precision,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.user_role not null default 'citizen',
  language public.language_code not null default 'en',
  created_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_hi text not null,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_en text not null,
  name_hi text not null,
  default_severity smallint not null check (default_severity between 1 and 5),
  is_individual boolean not null default false,
  default_department_id uuid references public.departments(id),
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id),
  category_id uuid not null references public.categories(id),
  title text not null,
  location extensions.geography(Point, 4326) not null,
  location_name text,
  locality text,
  status public.issue_status not null default 'reported',
  severity_override smallint null check (severity_override between 1 and 5),
  department_id uuid null references public.departments(id),
  rejection_reason text null,
  resolution_note text null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  verified_at timestamptz null,
  resolved_at timestamptz null,
  is_demo boolean not null default false
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  kind public.report_kind not null,
  description text,
  urgency smallint not null default 2 check (urgency between 1 and 3),
  people_affected int not null default 1 check (people_affected >= 1),
  created_at timestamptz not null default now(),
  unique (issue_id, user_id)
);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  report_id uuid null references public.reports(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  purpose public.media_purpose not null,
  media_type public.media_type not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table public.status_history (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  from_status public.issue_status null,
  to_status public.issue_status not null,
  changed_by uuid not null references public.profiles(id),
  note text,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  issue_id uuid not null references public.issues(id) on delete cascade,
  type text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz null
);

create table public.settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

create table public.geocode_cache (
  key text primary key,
  response jsonb not null,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_issues_location on public.issues using gist (location);
create index idx_issues_title_trgm on public.issues using gin (title extensions.gin_trgm_ops);
create index idx_issues_status on public.issues using btree (status);
create index idx_issues_city_category on public.issues using btree (city_id, category_id);
create index idx_reports_issue_id on public.reports using btree (issue_id);
create index idx_media_issue_id on public.media using btree (issue_id);
create index idx_notifications_user_created on public.notifications using btree (user_id, created_at desc);
