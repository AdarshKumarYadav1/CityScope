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

---

## 7. Phase 6: Category-Wise Heatmap & Geographic Hotspot Detection

Phase 6 adds PostGIS-backed spatial intelligence to the Operations Console (`/admin/map`), combining weighted issue density heatmaps with automated DBSCAN hotspot clustering.

### Database & PostGIS (`00015_phase6_heatmap_and_hotspots.sql`)

- **`public.utm_srid_for_point(lon, lat)`**: Computes the local WGS84 UTM EPSG code (e.g., EPSG `32643` for Bhopal, `32644` for Lucknow/Delhi) per issue/city so meter-based clustering uses metric coordinates rather than raw degrees.
- **`public.get_heatmap(p_city_id, p_category_id, p_statuses)`**:
  - Filters out `is_duplicate = true` issues and non-approved/private individual records as appropriate.
  - Uses Phase 5 `compute_priority_details(...)` for weighted intensity and enforces `priority_caps.reports` + `priority_weights` from `public.settings`.
  - Applies `privacy_blur_decimals` (3 decimals, ~110 m) for individual-category issues when called by unauthenticated or standard citizen users, while returning aggregate fields (`latitude`, `longitude`, `weight`, `category_id`, `issue_count`, `report_count`, `avg_priority_score`, `is_blurred`) without any citizen PII.
- **`public.get_hotspots(p_city_id, p_category_id, p_statuses)`**:
  - Reads `hotspot_cluster.distance_meters` (default `300`) and `hotspot_cluster.min_points` (default `3`) from `public.settings`.
  - Clusters issues per city and UTM zone via `ST_ClusterDBSCAN(geom_metric, eps => distance_meters, minpoints => min_points)`.
  - Pre-blurs individual-category points prior to clustering and masks centroid/locality (`locality = NULL`) for unauthorized callers when a cluster contains individual-category issues.
  - Returns cluster aggregates: `cluster_id`, `city_id`, `centroid_latitude`, `centroid_longitude`, `issue_count`, `total_reports`, `total_supporters`, `total_people_affected`, `dominant_category_id`, `locality`, `avg_priority_score`, `max_priority_score`, `max_priority_level`, `radius_meters`, and `has_individual`.

### Admin Web Console (`admin/`)

- **`leaflet.heat` (`HeatLayer`)**: Added to `admin/package.json` and integrated into `LeafletIssueMap.tsx` alongside metric `L.circle` + `L.circleMarker` hotspot cluster overlays.
- **Interactive Controls (`LiveMapPage.tsx`)**:
  - Live `City`, `Category`, and `Status` filters driving both `get_heatmap()` and `get_hotspots()` RPCs.
  - Mode switcher (`Both`, `Heatmap`, `Hotspots`, `Pins Only`), independent `Issue Pins` overlay toggle, dynamic legend, clear filters, loading/empty/RPC-missing states, and clickable hotspot cards.
  - **Hotspot Inspector Side Panel**: Displays cluster metrics, lists nearby matching issues to open `IssueDetailDrawer`, and deep-links to `/admin/issues` pre-filtered by dominant category, locality, and status (`IssuesPage.tsx`).

### Verification Suites

- **PostgreSQL / PostGIS SQL suite**: `supabase/tests/07_heatmap.sql`
- **Frontend Vitest suite**: `admin/src/__tests__/phase6Heatmap.test.tsx`

---

## 8. Phases 7–10: Complete Authority, Citizen & Admin Portals and Production Integration

### Database Migrations (`00016`–`00017`) & Edge Functions

1. **Migration `00016_phase7_authority_workflow_sync.sql`**:
   - Extends `public.authority_assignments` with `can_assign` and optional `NULL city_id` (All-Cities scope).
   - Updates `authority_can_access_issue`, `authority_list_issues`, and `authority_list_priority_issues` to support All-Cities authority assignments cleanly.
   - Adds the frontend-aligned `transition_issue_status(p_issue_id, p_action, p_note, p_department_id, p_assigned_to, p_due_at, p_resolution_storage_path)` RPC supporting `verify`, `assign`, `start_progress`, intermediate `progress_note` logging, `resolve` (mandatory note + uploaded photo), `reject`, and admin `reopen`.
2. **Migration `00017_phase9_admin_management_and_notifications.sql` & Edge Function `admin-manage-users`**:
   - Synchronizes `admin_update_account(p_target_user_id, ...)`, `admin_upsert_authority_assignment(..., p_can_assign, ...)` with optional `NULL city_id`, 3-arg `admin_provision_authority_by_email`, and non-destructive `admin_assign_issue` preserving existing `severity_override` when omitted.
   - Seeds `notification_settings` in `public.settings` and activates `trg_issues_notify_admins` (`notify_admins_on_new_issue`) to alert active administrators whenever a new citizen report is created.
   - Updates `admin-manage-users` Edge Function to support optional `city_id = null` and `can_assign`.

### Portal Capabilities & Routing

- **`/portal/*` (with `/citizen/*` alias redirects)**: Citizen Portal (`mobile/` Expo Web): registration/login/reset password, GPS + manual Leaflet pin picker, `reverse-geocode` Edge Function, compressed image/video uploads, `find_similar_issues` duplicate prevention + "I Face This Too", `My Reports`, `Nearby Issues`, `Community Feed`, `Profile`, and the **`Notifications`** center (`NotificationsScreen.tsx`).
- **`/authority/*`**: Department-scoped Authority Desk (`AuthorityDashboardPage`, `AuthorityIssuesPage`, `AuthorityIssueDetailPage` with assignment milestone strip, intermediate field progress notes, video/photo evidence viewer, resolution proof upload, and `AuthorityProfilePage`).
- **`/admin/*`**: Full Platform Oversight (`OverviewPage`, `IssuesPage` with original & supporting report inspection in `IssueDetailDrawer`, `LiveMapPage` heatmap/hotspots, `ResolvedPage` before/after comparison, `AnalyticsPage` with Department Performance & Resolution metrics, `NotificationsPage`, `AccountsPage` with role promotion/demotion & authority scopes, and `SettingsPage` with notification trigger settings & department officer counts).

### End-to-End Automated Test Suites & Build Verification

- **SQL Suites (run inside transaction rollback against linked Supabase/PostGIS)**:
  - `supabase/tests/07_heatmap.sql`
  - `supabase/tests/08_phase7_authority_workflow.sql`
  - `supabase/tests/09_phase9_admin_and_notifications.sql`
  - `supabase/tests/10_phase10_e2e_rbac.sql`
- **Admin & Authority Web (`admin/`)**: `.\node_modules\.bin\vitest.cmd run` + `.\node_modules\.bin\tsc.cmd -b --noEmit` + `.\node_modules\.bin\oxlint.cmd`
- **Citizen Portal (`mobile/`)**: `.\node_modules\.bin\jest.cmd` + `.\node_modules\.bin\tsc.cmd --noEmit`
- **Unified Production Web Build (`admin/` + `/portal`)**: `cd admin && npm run build`



