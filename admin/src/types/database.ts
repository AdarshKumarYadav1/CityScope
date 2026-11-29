export type UserRole = 'citizen' | 'admin' | 'authority';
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

export interface PriorityBreakdown {
  urgency_severity?: { score: number; max: number; urgency: number; severity: number };
  people_affected?: { score: number; max: number; value: number; cap: number };
  community_support?: { score: number; max: number; value: number; cap: number };
  geographic_recurrence?: { score: number; max: number; value: number; radius_meters: number };
  issue_age?: { score: number; max: number; days: number; cap_days: number };
  overdue_deadline?: { score: number; max: number; is_overdue: boolean };
}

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
  description?: string | null;
  is_active?: boolean;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  description_en?: string | null;
  description_hi?: string | null;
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
  phone?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface AuthorityAssignmentRow {
  id: string;
  user_id: string;
  department_id: string;
  city_id: string | null;
  can_verify: boolean;
  can_assign: boolean;
  can_resolve: boolean;
  can_reject: boolean;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AdminAccountRow {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  phone: string | null;
  language: LanguageCode;
  is_active: boolean;
  created_at: string;
  report_count: number;
}

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_role: UserRole;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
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
  assigned_to?: string | null;
  assigned_at?: string | null;
  in_progress_at?: string | null;
  due_at?: string | null;
  updated_at?: string;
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

export interface AuthorityIssueReportSummary {
  report_id: string;
  issue_id: string;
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
  actor_role?: UserRole;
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
  assigned_to: string | null;
  assigned_at: string | null;
  in_progress_at: string | null;
  due_at: string | null;
  rejection_reason: string | null;
  resolution_note: string | null;
  created_by: string;
  created_at: string;
  updated_at?: string;
  verified_at: string | null;
  resolved_at: string | null;
  is_demo: boolean;
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
  orig_urgency?: number | null;
  avg_urgency: number | null;
  original_description: string | null;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  is_overdue?: boolean;
  priority_breakdown?: PriorityBreakdown | null;
}

export interface PriorityScoringWeightsSetting {
  urgency_severity: number;
  people_affected: number;
  community_support: number;
  issue_age: number;
  overdue_deadline: number;
  geographic_recurrence: number;
}

export interface PriorityScoringCapsSetting {
  people_affected: number;
  supporters: number;
  age_days: number;
  recurrence_radius_meters: number;
  recurrence_count: number;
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

export type MapVisualizationMode = 'markers' | 'heatmap' | 'hotspots' | 'both';

export interface HeatmapPoint {
  latitude: number;
  longitude: number;
  weight: number;
  category_id: string;
  issue_count: number;
  report_count: number;
  avg_priority_score: number | null;
  is_blurred: boolean;
}

export interface HotspotCluster {
  cluster_id: number;
  city_id: string;
  centroid_latitude: number;
  centroid_longitude: number;
  issue_count: number;
  total_reports: number;
  total_supporters: number;
  total_people_affected: number;
  dominant_category_id: string;
  locality: string | null;
  avg_priority_score: number | null;
  max_priority_score: number | null;
  max_priority_level: PriorityLevel | null;
  radius_meters: number;
  has_individual: boolean;
}
