# Civic Issue Platform

Crowdsourced civic issue reporting and resolution platform (Phase 3: Reporting, GPS & Pin, Media Upload, Reverse Geocoder).

## Repository Structure

- `mobile/` — Citizen mobile app (Expo + React Native + TypeScript)
- `admin/` — Municipal admin web dashboard (React + Vite + TypeScript + Tailwind CSS)
- `supabase/` — Supabase CLI config, ordered SQL migrations, Edge Functions, configuration seed, and verification tests

## Prerequisites

- Node.js 20+ and npm
- A Supabase project (free tier supported)
- Optional: Docker + Supabase CLI (`npx supabase`) for local database development (remote deployment uses `--use-api` and does not require Docker)

## 1. Database, Auth & Edge Function Setup (Supabase)

1. Link and push migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote
   npx supabase db push --include-seed --remote
   ```
2. **Disable Email Confirmation (Prototype)**:
   - In the Supabase Dashboard, go to **Authentication → Providers → Email**.
   - Toggle **Confirm email** to **OFF** and save.
3. **Set LocationIQ API Key Secret & Deploy `reverse-geocode`**:
   - Create a free LocationIQ account at [my.locationiq.com](https://my.locationiq.com) (free tier: **5,000 requests/day**, **2 requests/second**, no credit card required; requires `"Search by LocationIQ.com"` attribution and 48-hour max request-response cache TTL on the free plan).
   - If the daily limit is reached, `reverse-geocode` returns `ok: false` and reports still save with coordinates and `null` names.
   - Set the secret (and remove any old `NOMINATIM_USER_AGENT` if present) and deploy without Docker:
   ```bash
   npx supabase secrets set LOCATIONIQ_API_KEY="<your-locationiq-token>"
   npx supabase secrets unset NOMINATIM_USER_AGENT
   npx supabase secrets list
   npx supabase functions deploy reverse-geocode --use-api --remote
   ```
4. **Run SQL verification tests**:
   - `supabase/tests/01_rls_and_schema.sql`
   - `supabase/tests/02_auth_profiles.sql`
   - `supabase/tests/03_reporting.sql`
5. **Run Edge Function integration tests** (`reverse-geocode`):
   Create `supabase/tests/.test-login` (gitignored) from `supabase/tests/.test-login.example` with a real test citizen's email and password, then run:
   ```bash
   node supabase/tests/test_reverse_geocode.mjs
   ```

### Creating the First Admin

Admins are never created through the apps.
1. Register a user in the mobile app (or add a user in Supabase Dashboard → **Authentication → Users**).
2. Promote that user to `admin` in the Supabase SQL Editor:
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

To test, typecheck, and build:

```bash
npx vitest run
npx tsc --noEmit
npm run build
```

## 3. Mobile App (`mobile/`)

```bash
cd mobile
cp .env.example .env
# Fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install
npx expo start -c
```

*(Use `-c` to clear the Metro cache after Tailwind/NativeWind config changes.)*

To test and typecheck:

```bash
npm test
npx tsc --noEmit
```

## 4. Phase 3 Manual Test Checklist

1. **Full happy path (GPS + photo + submit)**:
   - Open `mobile/` in Expo Go, tap **Report an Issue**, grant GPS permission, adjust the pin on the map, confirm the resolved place name appears underneath, attach a photo, choose urgency/people affected, and submit.
   - Confirm in Supabase SQL Editor:
     - `public.issues` has the new row with coordinates, `location_name`, and `locality`.
     - `public.reports` has the `'original'` report row.
     - `public.media` has the `'report'` media row.
     - `public.status_history` has the initial row (`from_status is null`, `to_status = 'reported'`).
     - The uploaded file exists in the private `issue-media` Storage bucket under `<user_id>/`.
2. **GPS denied**:
   - Deny location permission and open **Report an Issue**; confirm the pin starts at Bhopal's center and can be dragged/tapped manually.
3. **Over-length video**:
   - Try picking a video longer than `media_limits.max_video_seconds` (30s); confirm it is refused with the translated error before uploading.
4. **Pin outside Bhopal**:
   - Move the pin outside Bhopal's bounds and submit; confirm the hint appears and the database refuses submission with the translated out-of-city error.
5. **Airplane mode**:
   - Turn on Airplane mode and submit; confirm a translated network error is shown and no half-saved issue/report exists in the database.
6. **Hindi form**:
   - Switch to **हिन्दी** and verify all category names, labels, buttons, and errors display in Hindi.

## 5. Phase 3U Manual Visual Checklist (Mobile UI)

1. **Every screen in English and in Hindi**:
   - Check Login, Register, Home, and ReportScreen (plus Category modal) in both **English** and **हिन्दी**.
   - Verify Devanagari matras/vowels have no clipped top or bottom edges.
2. **Long Hindi text**:
   - Type a long Hindi string in Full Name, Title, and Description fields and confirm wrapping/scrolling works cleanly without clipping.
3. **360 dp phone width**:
   - Check on a narrow (~360 dp) phone/viewport that headers (`appName` + `LanguageSwitcher`) and chip rows (`Urgency`, `People Affected`) wrap cleanly without horizontal overflow.
4. **Keyboard open on every form**:
   - Focus Email, Password, Full Name, Title, and Description (multiline) and confirm `KeyboardAvoidingView` keeps the focused field and submit button reachable.
5. **Error, loading, and empty states**:
   - Trigger validation/network errors on Login, Register, and ReportScreen; verify red `Banner` and field error text are clearly readable.
   - Verify `LoadingState` on app boot and ReportScreen load, and the `LocationPickerMap` container + loading overlay + resolved address box.

---

## 6. Three-Portal Unified Web Platform (`/portal`, `/admin`, `/authority`)

CityScope exposes three role-isolated portals alongside the public landing page on a single web origin:

- `/` — Public Landing Page
- `/portal/*` — Citizen Web Portal (built directly from `mobile/` via Expo Web + React Native Web with `experiments.baseUrl: "/portal"`)
- `/admin/*` & `/admin/login` (plus `/login`) — Platform Administrator Portal
- `/authority/*` & `/authority/login` — Municipal Authority Portal (department & city scoped)

### Supabase Migrations & Edge Functions

1. Push all migrations including `00011` (Phase 4 duplicate detection & `submit_report`), `00012` (`authority` role enum), and `00013` (authority scope, workflows, citizen tracking, audit logs):
   ```bash
   npx supabase db push --remote
   ```
2. Deploy the `admin-manage-users` Edge Function (allows verified active admins to provision new municipal authority credentials server-side without ever exposing `service_role` in frontend bundles):
   ```bash
   npx supabase functions deploy admin-manage-users --use-api --remote
   ```
3. Configure **Supabase Auth → URL Configuration**:
   - **Site URL**: `https://<your-domain>`
   - **Additional Redirect URLs**: `https://<your-domain>/portal/**`, `http://localhost:8081/portal/**`, `http://localhost:4173/portal/**`
4. Run SQL verification suites against your linked PostgreSQL/PostGIS database:
   - `supabase/tests/04_duplicates.sql`
   - `supabase/tests/05_portals_and_authority.sql`

### Unified Web Build & Vercel Deployment

The unified build exports `mobile/` (`npx expo export --platform web`) and mounts `mobile/dist/` at `admin/dist/portal/`:

```bash
cd admin
npm run build
npx vite preview
```

For Vercel:
- Either set the Vercel Root Directory to `/` (uses root [vercel.json](file:///Users/harshkumar/Documents/GitHub/CityScope/vercel.json)) or `admin/` (uses [admin/vercel.json](file:///Users/harshkumar/Documents/GitHub/CityScope/admin/vercel.json)).
- Set environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the build script falls back to `VITE_*` if `EXPO_PUBLIC_*` is unset).

