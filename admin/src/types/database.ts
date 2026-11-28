export type UserRole = 'citizen' | 'admin';
export type LanguageCode = 'en' | 'hi';

export type IssueStatus =
  | 'reported'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type ReportKind = 'original' | 'support';
export type MediaPurpose = 'report' | 'resolution';
export type MediaType = 'photo' | 'video';
export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export interface CityRow {
  id: string;
  name_en: string;
  name_hi: string;
  center: unknown;
  bounds_south: number | null;
  bounds_west: number | null;
  bounds_north: number | null;
  bounds_east: number | null;
  is_active: boolean;
  created_at: string;
}

export interface DepartmentRow {
  id: string;
  name_en: string;
  name_hi: string;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  default_severity: number;
  is_individual: boolean;
  default_department_id: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ProfileRow {
  id: string;
  full_name: string | null;
  role: UserRole;
  language: LanguageCode;
  created_at?: string;
}

export interface IssueRow {
  id: string;
  city_id: string;
  category_id: string;
  title: string;
  location: unknown;
  location_name: string | null;
  locality: string | null;
  status: IssueStatus;
  severity_override: number | null;
  department_id: string | null;
  rejection_reason: string | null;
  resolution_note: string | null;
  created_by: string;
  created_at: string;
  verified_at: string | null;
  resolved_at: string | null;
  is_demo: boolean;
}

export interface ReportRow {
  id: string;
  issue_id: string;
  user_id: string;
  kind: ReportKind;
  description: string | null;
  urgency: number;
  people_affected: number;
  created_at: string;
}

export interface MediaRow {
  id: string;
  issue_id: string;
  report_id: string | null;
  uploaded_by: string;
  purpose: MediaPurpose;
  media_type: MediaType;
  storage_path: string;
  created_at: string;
}

export interface StatusHistoryRow {
  id: string;
  issue_id: string;
  from_status: IssueStatus | null;
  to_status: IssueStatus;
  changed_by: string;
  note: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  issue_id: string;
  type: string;
  created_at: string;
  read_at: string | null;
}

export interface SettingRow {
  key: string;
  value: unknown;
  description: string | null;
  updated_at: string;
}

export interface EnrichedIssue {
  id: string;
  city_id: string;
  category_id: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  location_name: string | null;
  locality: string | null;
  status: IssueStatus;
  severity_override: number | null;
  effective_severity: number;
  department_id: string | null;
  rejection_reason: string | null;
  resolution_note: string | null;
  created_by: string;
  created_at: string;
  verified_at: string | null;
  resolved_at: string | null;
  is_demo: boolean;
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
  avg_urgency: number | null;
  original_description: string | null;
  // Optional backend-provided priority fields (populated once Phase 5 SQL RPC/view is deployed)
  priority_score: number | null;
  priority_level: PriorityLevel | null;
}

export interface PriorityWeightsSetting {
  reports: number;
  people_affected: number;
  severity: number;
  time_pending: number;
  urgency: number;
}

export interface PriorityCapsSetting {
  reports: number;
  people_affected: number;
  days_pending: number;
}

export interface PriorityLevelsSetting {
  critical: number;
  high: number;
  medium: number;
}

export interface HotspotClusterSetting {
  distance_meters: number;
  min_points: number;
}

export interface MediaLimitsSetting {
  max_image_kb: number;
  max_video_seconds: number;
  max_video_mb: number;
}

export interface ReportLimitsSetting {
  title_max_length: number;
  description_max_length: number;
  max_media_per_report: number;
}
