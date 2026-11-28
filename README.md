# Civic Issue Platform

Crowdsourced civic issue reporting and resolution platform (Phase 1: Foundation).

## Repository Structure

- `mobile/` — Citizen mobile app (Expo + React Native + TypeScript)
- `admin/` — Municipal admin web dashboard (React + Vite + TypeScript + Tailwind CSS)
- `supabase/` — Supabase CLI config, ordered SQL migrations, configuration seed, and SQL verification tests

## Prerequisites

- Node.js 20+ and npm
- A Supabase project (free tier supported)
- Optional: Docker + Supabase CLI (`npx supabase`) for local database development

## 1. Database Setup (Supabase)

1. Create a new project at [supabase.com](https://supabase.com).
2. In the Supabase Dashboard, go to **SQL Editor** and run the migrations in order:
   - `supabase/migrations/00001_extensions_and_enums.sql`
   - `supabase/migrations/00002_tables_and_indexes.sql`
   - `supabase/migrations/00003_rls_and_views.sql`
   - `supabase/migrations/00004_storage.sql`
   *(Alternatively, link your project with `npx supabase link --project-ref <ref>` and run `npx supabase db push`.)*
3. Run `supabase/seed.sql` in the SQL Editor to load Bhopal, the 8 starter departments, 13 categories, and default settings.
4. Run `supabase/tests/01_rls_and_schema.sql` in the SQL Editor to verify RLS, views, and constraints.

### Creating the First Admin

Admins are never created through the apps. After a user signs up in Supabase Auth, promote them to `admin` in the SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = '<user-uuid-from-auth-users>';
```

## 2. Admin Web App (`admin/`)

```bash
cd admin
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

To typecheck and build:

```bash
npx tsc --noEmit
npm run build
```

## 3. Mobile App (`mobile/`)

```bash
cd mobile
cp .env.example .env
# Fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install
npx expo start
```
