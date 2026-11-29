import { supabase } from './supabase';
import { isRpcMissingError, type IssueStatus } from './duplicates';

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export interface PriorityFactorBreakdown {
  urgency_severity?: { score: number; max: number; urgency: number; severity: number };
  people_affected?: { score: number; max: number; value: number; cap: number };
  community_support?: { score: number; max: number; value: number; cap: number };
  geographic_recurrence?: { score: number; max: number; value: number; radius_meters: number };
  issue_age?: { score: number; max: number; days: number; cap_days: number };
  overdue_deadline?: { score: number; max: number; is_overdue: boolean };
}

export type CommunityFeedFilter =
  | 'all'
  | 'nearby'
  | 'most_supported'
  | 'recently_reported'
  | 'recently_updated'
  | 'high_urgency'
  | 'resolved';

export type CommunityFeedSort =
  | 'recent'
  | 'recently_updated'
  | 'most_supported'
  | 'highest_priority'
  | 'nearby';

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
  description_preview?: string | null;
  status: IssueStatus;
  created_at: string;
  updated_at?: string | null;
  resolved_at: string | null;
  is_individual: boolean;
  latitude: number | null;
  longitude: number | null;
  distance_meters: number | null;
  location_name: string | null;
  locality: string | null;
  urgency?: 1 | 2 | 3;
  supporter_count: number;
  report_count: number;
  total_people_affected: number;
  priority_score?: number | null;
  priority_level?: PriorityLevel | null;
  thumbnail_path?: string | null;
  thumbnailUrl?: string | null;
  already_supported: boolean;
  is_own_issue: boolean;
}

export interface CommunityFeedItem {
  issue_id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  title: string;
  description_preview: string | null;
  status: IssueStatus;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  is_individual: boolean;
  locality: string | null;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
  distance_meters: number | null;
  urgency: 1 | 2 | 3;
  supporter_count: number;
  report_count: number;
  total_people_affected: number;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  priority_breakdown: PriorityFactorBreakdown | null;
  thumbnail_path: string | null;
  thumbnailUrl?: string | null;
  already_supported: boolean;
  is_own_issue: boolean;
  total_count: number;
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

export interface CitizenPublicIssueDetail {
  issue_id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  title: string;
  description: string | null;
  status: IssueStatus;
  created_at: string;
  updated_at: string | null;
  verified_at: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  rejection_reason: string | null;
  is_individual: boolean;
  locality: string | null;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
  urgency: 1 | 2 | 3;
  supporter_count: number;
  report_count: number;
  total_people_affected: number;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  priority_breakdown: PriorityFactorBreakdown | null;
  already_supported: boolean;
  is_own_issue: boolean;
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

async function signPermittedPaths(paths: Array<string | null | undefined>): Promise<Map<string, string | null>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => Boolean(p && p.trim()))));
  const result = new Map<string, string | null>();
  if (unique.length === 0) return result;

  const signedPairs = await Promise.all(
    unique.map(async (storagePath) => {
      try {
        const { data } = await supabase.storage
          .from('issue-media')
          .createSignedUrl(storagePath, 3600);
        return [storagePath, data?.signedUrl ?? null] as const;
      } catch {
        return [storagePath, null] as const;
      }
    })
  );

  for (const [path, url] of signedPairs) {
    result.set(path, url);
  }
  return result;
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

export async function fetchCommunityFeed(params: {
  filter?: CommunityFeedFilter;
  sort?: CommunityFeedSort;
  categoryId?: string | null;
  status?: IssueStatus | null;
  search?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
  limit?: number;
  offset?: number;
}): Promise<{
  items: CommunityFeedItem[];
  totalCount: number;
  hasMore: boolean;
  backendReady: boolean;
}> {
  const limit = Math.min(25, Math.max(1, params.limit ?? 12));
  const offset = Math.max(0, params.offset ?? 0);

  const { data, error } = await supabase.rpc('get_community_feed', {
    p_filter: params.filter ?? 'all',
    p_sort: params.sort ?? 'recent',
    p_category_id: params.categoryId ?? null,
    p_status: params.status ?? null,
    p_search: params.search?.trim() ? params.search.trim() : null,
    p_latitude: params.latitude ?? null,
    p_longitude: params.longitude ?? null,
    p_radius_meters: params.radiusMeters ?? 5000,
    p_limit: limit,
    p_offset: offset,
  });

  if (!error) {
    const rawList = Array.isArray(data) ? (data as CommunityFeedItem[]) : [];
    const signedMap = await signPermittedPaths(rawList.map((row) => row.thumbnail_path));
    const items = rawList.map((row) => ({
      ...row,
      thumbnailUrl: row.thumbnail_path ? signedMap.get(row.thumbnail_path) ?? null : null,
    }));
    const totalCount = items.length > 0 ? Number(items[0].total_count ?? items.length) : offset;
    const hasMore = offset + items.length < totalCount;
    return { items, totalCount, hasMore, backendReady: true };
  }

  if (!isRpcMissingError(error)) {
    throw error;
  }

  // Graceful fallback to issues_public view when migration 00014 is not yet deployed remotely
  let query = supabase
    .from('issues_public')
    .select(
      'id, city_id, category_id, title, status, latitude, longitude, location_name, locality, created_at, resolved_at, report_count, total_people_affected, is_individual',
      { count: 'exact' }
    )
    .in(
      'status',
      params.filter === 'resolved' || params.status === 'resolved'
        ? ['resolved']
        : params.status
          ? [params.status]
          : ['reported', 'verified', 'assigned', 'in_progress', 'resolved']
    );

  if (params.categoryId) {
    query = query.eq('category_id', params.categoryId);
  }
  if (params.search?.trim()) {
    query = query.ilike('title', `%${params.search.trim()}%`);
  }

  if (params.filter === 'most_supported' || params.sort === 'most_supported') {
    query = query.order('report_count', { ascending: false }).order('created_at', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  const { data: pubData, error: pubErr, count } = await query.range(offset, offset + limit - 1);
  if (pubErr) throw pubErr;

  const fallbackItems: CommunityFeedItem[] = ((pubData ?? []) as Array<Record<string, unknown>>).map((row) => {
    const isIndiv = Boolean(row.is_individual);
    const repCount = Number(row.report_count ?? 1);
    return {
      issue_id: String(row.id),
      city_id: String(row.city_id),
      category_id: String(row.category_id),
      department_id: null,
      title: String(row.title ?? ''),
      description_preview: null,
      status: row.status as IssueStatus,
      created_at: String(row.created_at),
      updated_at: String(row.created_at),
      resolved_at: (row.resolved_at as string | null) ?? null,
      is_individual: isIndiv,
      locality: isIndiv ? null : ((row.locality as string | null) ?? null),
      location_name: isIndiv ? null : ((row.location_name as string | null) ?? null),
      latitude: isIndiv ? null : (typeof row.latitude === 'number' ? row.latitude : null),
      longitude: isIndiv ? null : (typeof row.longitude === 'number' ? row.longitude : null),
      distance_meters: null,
      urgency: 2,
      supporter_count: Math.max(0, repCount - 1),
      report_count: repCount,
      total_people_affected: Number(row.total_people_affected ?? 1),
      priority_score: null,
      priority_level: null,
      priority_breakdown: null,
      thumbnail_path: null,
      thumbnailUrl: null,
      already_supported: false,
      is_own_issue: false,
      total_count: count ?? 0,
    };
  });

  const totalCount = typeof count === 'number' ? count : offset + fallbackItems.length;
  return {
    items: fallbackItems,
    totalCount,
    hasMore: offset + fallbackItems.length < totalCount,
    backendReady: false,
  };
}

export async function fetchNearbyIssuesFiltered(params: {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  categoryId?: string | null;
  status?: IssueStatus | null;
  urgency?: 1 | 2 | 3 | null;
  recentDays?: number | null;
  limit?: number;
}): Promise<{ items: NearbyIssueItem[]; backendReady: boolean }> {
  const { data, error } = await supabase.rpc('get_nearby_issues_v2', {
    p_latitude: params.latitude,
    p_longitude: params.longitude,
    p_radius_meters: params.radiusMeters ?? 3000,
    p_category_id: params.categoryId ?? null,
    p_status: params.status ?? null,
    p_urgency: params.urgency ?? null,
    p_recent_days: params.recentDays ?? null,
    p_limit: params.limit ?? 100,
  });

  if (!error && Array.isArray(data)) {
    const rawList = data as NearbyIssueItem[];
    const signedMap = await signPermittedPaths(rawList.map((row) => row.thumbnail_path));
    return {
      items: rawList.map((row) => ({
        ...row,
        thumbnailUrl: row.thumbnail_path ? signedMap.get(row.thumbnail_path) ?? null : null,
      })),
      backendReady: true,
    };
  }

  if (error && !isRpcMissingError(error)) {
    throw error;
  }

  // Fallback to Phase 4/Portals 4-arg get_nearby_issues or issues_public view
  const legacyRes = await fetchNearbyIssues({
    latitude: params.latitude,
    longitude: params.longitude,
    radiusMeters: params.radiusMeters,
    categoryId: params.categoryId,
  });

  const cutoffMs =
    params.recentDays && params.recentDays > 0
      ? Date.now() - params.recentDays * 24 * 60 * 60 * 1000
      : null;

  const filtered = legacyRes.items.filter((item) => {
    if (params.status && item.status !== params.status) return false;
    if (cutoffMs && new Date(item.created_at).getTime() < cutoffMs) return false;
    return true;
  });

  return {
    items: filtered,
    backendReady: legacyRes.backendReady,
  };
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
  issue: CitizenPublicIssueDetail | null;
  history: CitizenIssueHistoryItem[];
  media: CitizenIssueMediaItem[];
  backendReady: boolean;
}> {
  const { data, error } = await supabase.rpc('get_issue_citizen_detail', {
    p_issue_id: issueId,
  });

  if (error) {
    if (isRpcMissingError(error)) {
      const [{ data: pubIssue, error: pubErr }, { data: medData }] = await Promise.all([
        supabase
          .from('issues_public')
          .select(
            'id, city_id, category_id, title, status, latitude, longitude, location_name, locality, created_at, resolved_at, report_count, total_people_affected, is_individual'
          )
          .eq('id', issueId)
          .maybeSingle(),
        supabase
          .from('media')
          .select('id, purpose, media_type, storage_path, created_at')
          .eq('issue_id', issueId)
          .order('created_at', { ascending: true }),
      ]);

      if (pubErr) throw pubErr;

      const rawMedia = (medData ?? []) as CitizenIssueMediaItem[];
      const signedMap = await signPermittedPaths(rawMedia.map((m) => m.storage_path));
      const withUrls = rawMedia.map((m) => ({
        ...m,
        signedUrl: signedMap.get(m.storage_path) ?? null,
      }));

      const fallbackIssue: CitizenPublicIssueDetail | null = pubIssue
        ? {
            issue_id: String(pubIssue.id),
            city_id: String(pubIssue.city_id),
            category_id: String(pubIssue.category_id),
            department_id: null,
            title: String(pubIssue.title ?? ''),
            description: null,
            status: pubIssue.status as IssueStatus,
            created_at: String(pubIssue.created_at),
            updated_at: null,
            verified_at: null,
            resolved_at: (pubIssue.resolved_at as string | null) ?? null,
            resolution_note: null,
            rejection_reason: null,
            is_individual: Boolean(pubIssue.is_individual),
            locality: Boolean(pubIssue.is_individual) ? null : ((pubIssue.locality as string | null) ?? null),
            location_name: Boolean(pubIssue.is_individual) ? null : ((pubIssue.location_name as string | null) ?? null),
            latitude: typeof pubIssue.latitude === 'number' ? pubIssue.latitude : null,
            longitude: typeof pubIssue.longitude === 'number' ? pubIssue.longitude : null,
            urgency: 2,
            supporter_count: Math.max(0, Number(pubIssue.report_count ?? 1) - 1),
            report_count: Number(pubIssue.report_count ?? 1),
            total_people_affected: Number(pubIssue.total_people_affected ?? 1),
            priority_score: null,
            priority_level: null,
            priority_breakdown: null,
            already_supported: false,
            is_own_issue: false,
          }
        : null;

      return { issue: fallbackIssue, history: [], media: withUrls, backendReady: false };
    }
    throw error;
  }

  const parsed = (data ?? {}) as {
    issue?: CitizenPublicIssueDetail | null;
    status_history?: CitizenIssueHistoryItem[];
    media?: CitizenIssueMediaItem[];
  };
  const mediaList = Array.isArray(parsed.media) ? parsed.media : [];
  const signedMap = await signPermittedPaths(mediaList.map((m) => m.storage_path));
  const withUrls = mediaList.map((m) => ({
    ...m,
    signedUrl: signedMap.get(m.storage_path) ?? null,
  }));

  return {
    issue: parsed.issue ?? null,
    history: Array.isArray(parsed.status_history) ? parsed.status_history : [],
    media: withUrls,
    backendReady: true,
  };
}

export interface CitizenNotificationItem {
  id: string;
  user_id: string;
  issue_id: string;
  type: string;
  created_at: string;
  read_at: string | null;
  issue_title?: string | null;
  issue_status?: IssueStatus | null;
  issue_locality?: string | null;
}

export async function fetchCitizenNotifications(
  userId: string
): Promise<CitizenNotificationItem[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, user_id, issue_id, type, created_at, read_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw error;

  const rawList = Array.isArray(data) ? (data as CitizenNotificationItem[]) : [];
  if (rawList.length === 0) return [];

  const issueIds = Array.from(new Set(rawList.map((n) => n.issue_id).filter(Boolean)));
  const issueMap = new Map<
    string,
    { title: string | null; status: IssueStatus | null; locality: string | null }
  >();

  if (issueIds.length > 0) {
    try {
      const myRes = await fetchMyReportedIssues(userId);
      for (const my of myRes.items) {
        issueMap.set(my.issue_id, {
          title: my.title,
          status: my.status,
          locality: my.is_individual ? null : my.locality,
        });
      }
    } catch {
      // Fall back safely to issues_public view below
    }

    const missingIds = issueIds.filter((id) => !issueMap.has(id));
    if (missingIds.length > 0) {
      try {
        const { data: pubRows } = await supabase
          .from('issues_public')
          .select('id, title, status, locality, is_individual')
          .in('id', missingIds);

        for (const row of (pubRows ?? []) as Array<Record<string, unknown>>) {
          const isIndiv = Boolean(row.is_individual);
          issueMap.set(String(row.id), {
            title: (row.title as string | null) ?? null,
            status: (row.status as IssueStatus | null) ?? null,
            locality: isIndiv ? null : ((row.locality as string | null) ?? null),
          });
        }
      } catch {
        // Non-fatal title enrichment fallback
      }
    }
  }

  return rawList.map((notif) => {
    const meta = issueMap.get(notif.issue_id);
    return {
      ...notif,
      issue_title: meta?.title ?? null,
      issue_status: meta?.status ?? null,
      issue_locality: meta?.locality ?? null,
    };
  });
}

export async function markCitizenNotificationRead(
  notificationId: string,
  userId: string
): Promise<string> {
  const readAt = new Date().toISOString();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: readAt })
    .eq('id', notificationId)
    .eq('user_id', userId);
  if (error) throw error;
  return readAt;
}

export async function markAllCitizenNotificationsRead(userId: string): Promise<string> {
  const readAt = new Date().toISOString();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: readAt })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return readAt;
}
