import { supabase } from './supabase';
import { isRpcMissingError, type IssueStatus } from './duplicates';

export interface MyReportedIssue {
  issue_id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  title: string;
  status: IssueStatus;
  resolution_note: string | null;
  rejection_reason: string | null;
  created_at: string;
  verified_at: string | null;
  resolved_at: string | null;
  is_individual: boolean;
  locality: string | null;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
  my_report_id: string;
  my_report_kind: 'original' | 'support';
  my_description: string | null;
  my_urgency: 1 | 2 | 3;
  my_people_affected: number;
  my_reported_at: string;
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
}

export interface NearbyIssueItem {
  issue_id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  title: string;
  status: IssueStatus;
  created_at: string;
  resolved_at: string | null;
  is_individual: boolean;
  latitude: number | null;
  longitude: number | null;
  distance_meters: number | null;
  location_name: string | null;
  locality: string | null;
  supporter_count: number;
  report_count: number;
  total_people_affected: number;
  already_supported: boolean;
  is_own_issue: boolean;
}

export interface CitizenIssueHistoryItem {
  id: string;
  from_status: IssueStatus | null;
  to_status: IssueStatus;
  note: string | null;
  actor_role: 'citizen' | 'admin' | 'authority';
  created_at: string;
}

export interface CitizenIssueMediaItem {
  id: string;
  purpose: 'report' | 'resolution';
  media_type: 'photo' | 'video';
  storage_path: string;
  created_at: string;
  signedUrl?: string | null;
}

export interface CitizenCategory {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  is_individual: boolean;
  sort_order: number;
}

export interface CitizenDepartment {
  id: string;
  name_en: string;
  name_hi: string;
}

export interface CitizenCity {
  id: string;
  name_en: string;
  name_hi: string;
  center: { type: string; coordinates: [number, number] } | null;
  bounds_south: number | null;
  bounds_west: number | null;
  bounds_north: number | null;
  bounds_east: number | null;
}

export async function fetchCitizenMetadata(): Promise<{
  categories: CitizenCategory[];
  departments: CitizenDepartment[];
  cities: CitizenCity[];
  tileUrl: string;
  tileAttribution: string;
  peopleAffectedOptions: number[];
}> {
  const [catRes, deptRes, cityRes, settingsRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, slug, name_en, name_hi, is_individual, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('departments')
      .select('id, name_en, name_hi')
      .order('name_en', { ascending: true }),
    supabase
      .from('cities')
      .select('id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east')
      .eq('is_active', true),
    supabase
      .from('settings')
      .select('key, value')
      .in('key', ['map_tile_url', 'map_tile_attribution', 'people_affected_options']),
  ]);

  if (catRes.error) throw catRes.error;
  if (cityRes.error) throw cityRes.error;

  const settingsMap = new Map<string, unknown>(
    (settingsRes.data ?? []).map((r) => [r.key as string, r.value])
  );

  const tileUrl =
    typeof settingsMap.get('map_tile_url') === 'string'
      ? (settingsMap.get('map_tile_url') as string)
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const tileAttribution =
    typeof settingsMap.get('map_tile_attribution') === 'string'
      ? (settingsMap.get('map_tile_attribution') as string)
      : '© OpenStreetMap contributors';
  const peopleOptsRaw = settingsMap.get('people_affected_options');
  const peopleAffectedOptions = Array.isArray(peopleOptsRaw)
    ? (peopleOptsRaw as number[])
    : [1, 5, 10, 25, 50, 100];

  return {
    categories: (catRes.data ?? []) as CitizenCategory[],
    departments: (deptRes.data ?? []) as CitizenDepartment[],
    cities: (cityRes.data ?? []) as CitizenCity[],
    tileUrl,
    tileAttribution,
    peopleAffectedOptions,
  };
}

export async function fetchMyReportedIssues(userId: string): Promise<{
  items: MyReportedIssue[];
  backendReady: boolean;
}> {
  const { data, error } = await supabase.rpc('get_my_reported_issues');

  if (!error) {
    return {
      items: Array.isArray(data) ? (data as MyReportedIssue[]) : [],
      backendReady: true,
    };
  }

  if (!isRpcMissingError(error)) {
    throw error;
  }

  // Graceful fallback when migration 00013 is not yet deployed: query user's own reports + issues_public
  const { data: myReps, error: repErr } = await supabase
    .from('reports')
    .select('id, issue_id, kind, description, urgency, people_affected, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (repErr) throw repErr;
  const reportsList = (myReps ?? []) as Array<{
    id: string;
    issue_id: string;
    kind: 'original' | 'support';
    description: string | null;
    urgency: 1 | 2 | 3;
    people_affected: number;
    created_at: string;
  }>;
  if (reportsList.length === 0) {
    return { items: [], backendReady: false };
  }

  const issueIds = reportsList.map((r) => r.issue_id);
  const { data: pubIssues } = await supabase
    .from('issues_public')
    .select(
      'id, city_id, category_id, title, status, latitude, longitude, location_name, locality, created_at, resolved_at, report_count, total_people_affected, is_individual'
    )
    .in('id', issueIds);

  const pubMap = new Map(
    ((pubIssues ?? []) as Array<Record<string, unknown>>).map((row) => [String(row.id), row])
  );

  const fallbackItems: MyReportedIssue[] = reportsList
    .map<MyReportedIssue | null>((rep) => {
      const pub = pubMap.get(rep.issue_id);
      if (!pub) return null;
      const repCount = Number(pub.report_count ?? 1);
      return {
        issue_id: rep.issue_id,
        city_id: String(pub.city_id),
        category_id: String(pub.category_id),
        department_id: null,
        title: String(pub.title ?? ''),
        status: pub.status as IssueStatus,
        resolution_note: null,
        rejection_reason: null,
        created_at: String(pub.created_at),
        verified_at: null,
        resolved_at: (pub.resolved_at as string | null) ?? null,
        is_individual: Boolean(pub.is_individual),
        locality: (pub.locality as string | null) ?? null,
        location_name: (pub.location_name as string | null) ?? null,
        latitude: typeof pub.latitude === 'number' ? pub.latitude : null,
        longitude: typeof pub.longitude === 'number' ? pub.longitude : null,
        my_report_id: rep.id,
        my_report_kind: rep.kind,
        my_description: rep.description,
        my_urgency: rep.urgency,
        my_people_affected: rep.people_affected,
        my_reported_at: rep.created_at,
        report_count: repCount,
        supporter_count: Math.max(0, repCount - 1),
        total_people_affected: Number(pub.total_people_affected ?? rep.people_affected),
      };
    })
    .filter((x): x is MyReportedIssue => x !== null);

  return { items: fallbackItems, backendReady: false };
}

export async function fetchNearbyIssues(params: {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  categoryId?: string | null;
}): Promise<{ items: NearbyIssueItem[]; backendReady: boolean }> {
  const { data, error } = await supabase.rpc('get_nearby_issues', {
    p_latitude: params.latitude,
    p_longitude: params.longitude,
    p_radius_meters: params.radiusMeters ?? 3000,
    p_category_id: params.categoryId ?? null,
  });

  if (!error) {
    return {
      items: Array.isArray(data) ? (data as NearbyIssueItem[]) : [],
      backendReady: true,
    };
  }

  if (!isRpcMissingError(error)) {
    throw error;
  }

  // Fallback to issues_public view when migration 00013 is not yet deployed
  let query = supabase
    .from('issues_public')
    .select(
      'id, city_id, category_id, title, status, latitude, longitude, location_name, locality, created_at, resolved_at, report_count, total_people_affected, is_individual'
    )
    .in('status', ['reported', 'verified', 'assigned', 'in_progress', 'resolved'])
    .order('created_at', { ascending: false })
    .limit(50);

  if (params.categoryId) {
    query = query.eq('category_id', params.categoryId);
  }

  const { data: pubData, error: pubErr } = await query;
  if (pubErr) throw pubErr;

  const items: NearbyIssueItem[] = ((pubData ?? []) as Array<Record<string, unknown>>).map((row) => {
    const isIndiv = Boolean(row.is_individual);
    const repCount = Number(row.report_count ?? 1);
    return {
      issue_id: String(row.id),
      city_id: String(row.city_id),
      category_id: String(row.category_id),
      department_id: null,
      title: String(row.title ?? ''),
      status: row.status as IssueStatus,
      created_at: String(row.created_at),
      resolved_at: (row.resolved_at as string | null) ?? null,
      is_individual: isIndiv,
      latitude: typeof row.latitude === 'number' ? row.latitude : null,
      longitude: typeof row.longitude === 'number' ? row.longitude : null,
      distance_meters: null,
      location_name: isIndiv ? null : ((row.location_name as string | null) ?? null),
      locality: isIndiv ? null : ((row.locality as string | null) ?? null),
      supporter_count: Math.max(0, repCount - 1),
      report_count: repCount,
      total_people_affected: Number(row.total_people_affected ?? 1),
      already_supported: false,
      is_own_issue: false,
    };
  });

  return { items, backendReady: false };
}

export async function fetchCitizenIssueDetail(issueId: string): Promise<{
  history: CitizenIssueHistoryItem[];
  media: CitizenIssueMediaItem[];
}> {
  const { data, error } = await supabase.rpc('get_issue_citizen_detail', {
    p_issue_id: issueId,
  });

  if (error) {
    if (isRpcMissingError(error)) {
      const { data: medData } = await supabase
        .from('media')
        .select('id, purpose, media_type, storage_path, created_at')
        .eq('issue_id', issueId)
        .order('created_at', { ascending: true });

      const rawMedia = (medData ?? []) as CitizenIssueMediaItem[];
      const withUrls = await Promise.all(
        rawMedia.map(async (m) => {
          const { data: signed } = await supabase.storage
            .from('issue-media')
            .createSignedUrl(m.storage_path, 3600);
          return { ...m, signedUrl: signed?.signedUrl ?? null };
        })
      );
      return { history: [], media: withUrls };
    }
    throw error;
  }

  const parsed = (data ?? {}) as {
    status_history?: CitizenIssueHistoryItem[];
    media?: CitizenIssueMediaItem[];
  };
  const mediaList = Array.isArray(parsed.media) ? parsed.media : [];
  const withUrls = await Promise.all(
    mediaList.map(async (m) => {
      const { data: signed } = await supabase.storage
        .from('issue-media')
        .createSignedUrl(m.storage_path, 3600);
      return { ...m, signedUrl: signed?.signedUrl ?? null };
    })
  );

  return {
    history: Array.isArray(parsed.status_history) ? parsed.status_history : [],
    media: withUrls,
  };
}
