-- Idempotent configuration seed (no sample issues, reports, or users)

-- 1. City: Bhopal (bounds are approximate and editable)
insert into public.cities (
  id,
  name_en,
  name_hi,
  center,
  bounds_south,
  bounds_west,
  bounds_north,
  bounds_east,
  is_active
)
values (
  '00000000-0000-0000-0000-000000000001',
  'Bhopal',
  'भोपाल',
  extensions.st_setsrid(extensions.st_makepoint(77.4126, 23.2599), 4326)::extensions.geography,
  23.15,
  77.30,
  23.35,
  77.55,
  true
)
on conflict (id) do update set
  name_en = excluded.name_en,
  name_hi = excluded.name_hi,
  center = excluded.center,
  bounds_south = excluded.bounds_south,
  bounds_west = excluded.bounds_west,
  bounds_north = excluded.bounds_north,
  bounds_east = excluded.bounds_east,
  is_active = excluded.is_active;

-- 2. Departments (8 starter departments)
insert into public.departments (id, name_en, name_hi)
values
  ('00000000-0000-0000-0001-000000000001', 'Roads', 'सड़क विभाग'),
  ('00000000-0000-0000-0001-000000000002', 'Electricity and Streetlights', 'बिजली और स्ट्रीटलाइट'),
  ('00000000-0000-0000-0001-000000000003', 'Sanitation', 'स्वच्छता'),
  ('00000000-0000-0000-0001-000000000004', 'Water Supply', 'जल आपूर्ति'),
  ('00000000-0000-0000-0001-000000000005', 'Drainage and Sewage', 'जल निकासी और सीवेज'),
  ('00000000-0000-0000-0001-000000000006', 'Traffic', 'यातायात'),
  ('00000000-0000-0000-0001-000000000007', 'Parks and Public Spaces', 'उद्यान और सार्वजनिक स्थान'),
  ('00000000-0000-0000-0001-000000000008', 'General Administration', 'सामान्य प्रशासन')
on conflict (id) do update set
  name_en = excluded.name_en,
  name_hi = excluded.name_hi;

-- 3. Categories (exactly 13)
insert into public.categories (
  slug,
  name_en,
  name_hi,
  default_severity,
  is_individual,
  default_department_id,
  sort_order,
  is_active
)
values
  ('roads-potholes', 'Roads & Potholes', 'सड़क और गड्ढे', 3, false, '00000000-0000-0000-0001-000000000001', 1, true),
  ('streetlights', 'Streetlights', 'स्ट्रीटलाइट', 3, false, '00000000-0000-0000-0001-000000000002', 2, true),
  ('garbage-sanitation', 'Garbage & Sanitation', 'कचरा और स्वच्छता', 3, false, '00000000-0000-0000-0001-000000000003', 3, true),
  ('water-supply', 'Water Supply', 'जल आपूर्ति', 4, true, '00000000-0000-0000-0001-000000000004', 4, true),
  ('drainage-waterlogging', 'Drainage & Waterlogging', 'जल निकासी और जलभराव', 4, false, '00000000-0000-0000-0001-000000000005', 5, true),
  ('electricity', 'Electricity', 'बिजली', 4, true, '00000000-0000-0000-0001-000000000002', 6, true),
  ('traffic-signals', 'Traffic & Signals', 'यातायात और सिग्नल', 4, false, '00000000-0000-0000-0001-000000000006', 7, true),
  ('public-toilets', 'Public Toilets', 'सार्वजनिक शौचालय', 2, false, '00000000-0000-0000-0001-000000000003', 8, true),
  ('parks-public-spaces', 'Parks & Public Spaces', 'पार्क और सार्वजनिक स्थान', 2, false, '00000000-0000-0000-0001-000000000007', 9, true),
  ('stray-animals', 'Stray Animals', 'आवारा पशु', 3, false, '00000000-0000-0000-0001-000000000008', 10, true),
  ('sewage-wastewater', 'Sewage & Wastewater', 'सीवेज और गंदा पानी', 4, false, '00000000-0000-0000-0001-000000000005', 11, true),
  ('public-infrastructure', 'Public Infrastructure', 'सार्वजनिक बुनियादी ढांचा', 2, false, '00000000-0000-0000-0001-000000000008', 12, true),
  ('other', 'Other', 'अन्य', 2, false, '00000000-0000-0000-0001-000000000008', 13, true)
on conflict (slug) do update set
  name_en = excluded.name_en,
  name_hi = excluded.name_hi,
  default_severity = excluded.default_severity,
  is_individual = excluded.is_individual,
  default_department_id = excluded.default_department_id,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

-- 4. Settings (starting values, stored as JSONB)
insert into public.settings (key, value, description)
values
  (
    'priority_weights',
    '{"reports": 0.35, "people_affected": 0.30, "severity": 0.20, "time_pending": 0.10, "urgency": 0.05}'::jsonb,
    'Weights for computing issue priority score (must sum to 1.0)'
  ),
  (
    'priority_caps',
    '{"reports": 20, "people_affected": 100, "days_pending": 30}'::jsonb,
    'Normalization caps for priority score components'
  ),
  (
    'priority_levels',
    '{"critical": 75, "high": 50, "medium": 30}'::jsonb,
    'Minimum priority score thresholds (0-29 Low, 30-49 Medium, 50-74 High, 75-100 Critical)'
  ),
  (
    'priority_scoring_weights',
    '{"urgency_severity": 25, "people_affected": 20, "community_support": 20, "issue_age": 15, "overdue_deadline": 10, "geographic_recurrence": 10}'::jsonb,
    'Phase 5 server-side priority scoring factor weights (must sum to 100)'
  ),
  (
    'priority_scoring_caps',
    '{"people_affected": 100, "supporters": 20, "age_days": 30, "recurrence_radius_meters": 500, "recurrence_count": 5}'::jsonb,
    'Caps and spatial recurrence parameters for Phase 5 priority scoring'
  ),
  (
    'duplicate_radius_meters',
    '100'::jsonb,
    'Search radius in meters for duplicate issue detection'
  ),
  (
    'duplicate_text_similarity_min',
    '0.3'::jsonb,
    'Minimum pg_trgm similarity threshold for duplicate title matching'
  ),
  (
    'duplicate_max_results',
    '5'::jsonb,
    'Maximum number of candidate duplicate issues returned'
  ),
  (
    'hotspot_cluster',
    '{"distance_meters": 300, "min_points": 3}'::jsonb,
    'Spatial clustering parameters for hotspot detection'
  ),
  (
    'privacy_blur_decimals',
    '2'::jsonb,
    'Number of decimal places to round coordinates for individual-category issues'
  ),
  (
    'media_limits',
    '{"max_image_kb": 1024, "max_video_seconds": 30, "max_video_mb": 25}'::jsonb,
    'Client upload limits for issue photos and videos'
  ),
  (
    'map_tile_url',
    '"https://tile.openstreetmap.org/{z}/{x}/{y}.png"'::jsonb,
    'Tile URL template for maps'
  ),
  (
    'map_tile_attribution',
    '"© OpenStreetMap contributors"'::jsonb,
    'Attribution text displayed on maps'
  ),
  (
    'geocode',
    '{"min_interval_ms": 1000, "cache_decimals": 4, "max_wait_ms": 5000, "cache_ttl_hours": 48, "locality_fields": ["neighbourhood", "suburb", "residential", "quarter", "village", "town"]}'::jsonb,
    'Geocoding rate limit interval, cache precision, max queue wait, cache TTL hours, and locality extraction order'
  ),
  (
    'report_limits',
    '{"title_max_length": 120, "description_max_length": 1000, "max_media_per_report": 1}'::jsonb,
    'Character and attachment limits for citizen issue reports'
  ),
  (
    'people_affected_options',
    '[1, 5, 10, 25, 50, 100]'::jsonb,
    'Allowed discrete options for the people affected selector'
  ),
  (
    'notification_settings',
    '{"notify_admins_on_new_issue": true, "notify_citizens_on_status": true, "notify_citizens_on_progress_note": true}'::jsonb,
    'Controls automatic in-app notifications for new citizen submissions, status transitions, and field progress notes'
  )
on conflict (key) do update set
  value = excluded.value,
  description = excluded.description,
  updated_at = now();
