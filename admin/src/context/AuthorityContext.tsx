import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { parsePostgisPoint } from '../lib/geo';
import { compareByPriorityQueue } from '../lib/priority';
import { isRpcMissingError, uploadResolutionPhoto } from '../lib/rpcHelpers';
import type {
  AuthorityAssignmentRow,
  AuthorityIssueReportSummary,
  CategoryRow,
  CityRow,
  DepartmentRow,
  IssueStatus,
  MediaRow,
  PriorityBreakdown,
  PriorityLevel,
  StatusHistoryRow,
} from '../types/database';

export interface AuthorityScopedIssue {
  id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  assigned_to: string | null;
  title: string;
  status: IssueStatus;
  severity_override: number | null;
  effective_severity: number;
  latitude: number | null;
  longitude: number | null;
  location_name: string | null;
  locality: string | null;
  rejection_reason: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  verified_at: string | null;
  assigned_at: string | null;
  in_progress_at: string | null;
  resolved_at: string | null;
  due_at: string | null;
  is_demo: boolean;
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
  orig_urgency: number;
  avg_urgency: number | null;
  original_description: string | null;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  priority_breakdown: PriorityBreakdown | null;
  isOverdue: boolean;
}

export interface AuthorityIssuePermissions {
  canVerify: boolean;
  canAssign: boolean;
  canResolve: boolean;
  canReject: boolean;
}

interface AuthorityContextValue {
  issues: AuthorityScopedIssue[];
  categories: CategoryRow[];
  departments: DepartmentRow[];
  cities: CityRow[];
  media: MediaRow[];
  statusHistory: StatusHistoryRow[];
  assignments: AuthorityAssignmentRow[];
  tileUrl: string;
  tileAttribution: string;
  loading: boolean;
  error: string | null;
  backendReady: boolean;
  priorityBackendReady: boolean;
  globalSearch: string;
  setGlobalSearch: (value: string) => void;
  refreshAll: () => Promise<void>;
  getPermissionsForIssue: (issue: AuthorityScopedIssue) => AuthorityIssuePermissions;
  fetchIssueReports: (issueId: string) => Promise<AuthorityIssueReportSummary[]>;
  getSignedMediaUrl: (storagePath: string) => Promise<string | null>;
  transitionIssueStatus: (params: {
    issueId: string;
    action: 'verify' | 'assign' | 'start_progress' | 'progress_note' | 'resolve' | 'reject';
    note?: string | null;
    dueAt?: string | null;
    resolutionFile?: File | null;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const AuthorityContext = createContext<AuthorityContextValue | null>(null);

interface AuthorityRpcRow {
  issue_id: string;
  city_id: string;
  category_id: string;
  department_id: string | null;
  assigned_to: string | null;
  title: string;
  status: IssueStatus;
  severity_override: number | null;
  effective_severity?: number;
  location?: unknown;
  latitude?: number | null;
  longitude?: number | null;
  location_name: string | null;
  locality: string | null;
  rejection_reason: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at?: string | null;
  verified_at: string | null;
  assigned_at: string | null;
  in_progress_at: string | null;
  resolved_at: string | null;
  due_at: string | null;
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
  orig_urgency?: number | null;
  avg_urgency: number | null;
  original_description: string | null;
  priority_score?: number | null;
  priority_level?: PriorityLevel | null;
  is_overdue?: boolean;
  priority_breakdown?: PriorityBreakdown | null;
}

const OVERDUE_MS = 7 * 24 * 60 * 60 * 1000;

export function AuthorityProvider({ children }: { children: ReactNode }) {
  const { session, profile, authorityAssignments } = useAuth();

  const [rawIssues, setRawIssues] = useState<AuthorityRpcRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryRow[]>([]);
  const [tileUrl, setTileUrl] = useState('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  const [tileAttribution, setTileAttribution] = useState('© OpenStreetMap contributors');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(true);
  const [priorityBackendReady, setPriorityBackendReady] = useState(true);
  const [globalSearch, setGlobalSearch] = useState('');

  const refreshAll = useCallback(async () => {
    if (!session || profile?.role !== 'authority') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const fetchIssuesRpc = async () => {
        if (typeof supabase.rpc !== 'function') {
          return { data: null, error: { code: 'PGRST202', message: 'RPC unavailable' }, hasPriority: false };
        }
        const priorityRes = await supabase.rpc('authority_list_priority_issues');
        if (!priorityRes.error && Array.isArray(priorityRes.data)) {
          return { ...priorityRes, hasPriority: true };
        }
        if (priorityRes.error && !isRpcMissingError(priorityRes.error)) {
          return { ...priorityRes, hasPriority: true };
        }
        const legacyRes = await supabase.rpc('authority_list_issues');
        return { ...legacyRes, hasPriority: false };
      };

      const [rpcRes, catRes, deptRes, cityRes, settingsRes] = await Promise.all([
        fetchIssuesRpc(),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('departments').select('*').order('name_en', { ascending: true }),
        supabase.from('cities').select('*').order('name_en', { ascending: true }),
        supabase
          .from('settings')
          .select('key, value')
          .in('key', ['map_tile_url', 'map_tile_attribution']),
      ]);

      setPriorityBackendReady(Boolean(rpcRes.hasPriority));

      if (rpcRes.error) {
        if (isRpcMissingError(rpcRes.error)) {
          setBackendReady(false);
          setRawIssues([]);
        } else {
          setError(rpcRes.error.message);
        }
      } else {
        setBackendReady(true);
        const list = Array.isArray(rpcRes.data) ? (rpcRes.data as AuthorityRpcRow[]) : [];
        setRawIssues(list);

        if (list.length > 0) {
          const ids = list.map((i) => i.issue_id);
          const [mediaRes, histRes] = await Promise.all([
            supabase.from('media').select('*').in('issue_id', ids).order('created_at', { ascending: true }),
            supabase.from('status_history').select('*').in('issue_id', ids).order('created_at', { ascending: true }),
          ]);
          setMedia((mediaRes.data ?? []) as MediaRow[]);
          setStatusHistory((histRes.data ?? []) as StatusHistoryRow[]);
        } else {
          setMedia([]);
          setStatusHistory([]);
        }
      }

      setCategories((catRes.data ?? []) as CategoryRow[]);
      setDepartments((deptRes.data ?? []) as DepartmentRow[]);
      setCities((cityRes.data ?? []) as CityRow[]);

      for (const s of (settingsRes.data ?? []) as Array<{ key: string; value: unknown }>) {
        if (s.key === 'map_tile_url' && typeof s.value === 'string') setTileUrl(s.value);
        if (s.key === 'map_tile_attribution' && typeof s.value === 'string') {
          setTileAttribution(s.value);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scoped issues.');
    } finally {
      setLoading(false);
    }
  }, [session, profile]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const issues = useMemo<AuthorityScopedIssue[]>(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const now = Date.now();
    return rawIssues
      .map((row) => {
        const coords =
          typeof row.latitude === 'number' && typeof row.longitude === 'number'
            ? { latitude: row.latitude, longitude: row.longitude }
            : parsePostgisPoint(row.location);
        const cat = catMap.get(row.category_id);
        const activeOpen = row.status !== 'resolved' && row.status !== 'rejected';
        const duePassed = row.due_at ? new Date(row.due_at).getTime() < now : false;
        const agePassed = now - new Date(row.created_at).getTime() > OVERDUE_MS;
        return {
          id: row.issue_id,
          city_id: row.city_id,
          category_id: row.category_id,
          department_id: row.department_id,
          assigned_to: row.assigned_to,
          title: row.title,
          status: row.status,
          severity_override: row.severity_override,
          effective_severity: row.effective_severity ?? row.severity_override ?? cat?.default_severity ?? 3,
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          location_name: row.location_name,
          locality: row.locality,
          rejection_reason: row.rejection_reason,
          resolution_note: row.resolution_note,
          created_at: row.created_at,
          updated_at: row.updated_at || row.resolved_at || row.in_progress_at || row.assigned_at || row.verified_at || row.created_at,
          verified_at: row.verified_at,
          assigned_at: row.assigned_at,
          in_progress_at: row.in_progress_at,
          resolved_at: row.resolved_at,
          due_at: row.due_at,
          is_demo: false,
          report_count: Number(row.report_count ?? 0),
          supporter_count: Number(row.supporter_count ?? 0),
          total_people_affected: Number(row.total_people_affected ?? 0),
          orig_urgency: Number(row.orig_urgency ?? Math.round(row.avg_urgency ?? 2)),
          avg_urgency: row.avg_urgency !== null ? Number(row.avg_urgency) : null,
          original_description: row.original_description,
          priority_score:
            typeof row.priority_score === 'number' ? Number(row.priority_score) : null,
          priority_level: row.priority_level ?? null,
          priority_breakdown: row.priority_breakdown ?? null,
          isOverdue:
            typeof row.is_overdue === 'boolean'
              ? row.is_overdue
              : activeOpen && (duePassed || agePassed),
        };
      })
      .sort(compareByPriorityQueue);
  }, [rawIssues, categories]);

  const getPermissionsForIssue = useCallback(
    (issue: AuthorityScopedIssue): AuthorityIssuePermissions => {
      const matching = authorityAssignments.filter(
        (a) =>
          a.is_active &&
          a.department_id === issue.department_id &&
          (a.city_id === null || a.city_id === issue.city_id)
      );
      return {
        canVerify: matching.some((a) => a.can_verify),
        canAssign: matching.some((a) => a.can_assign),
        canResolve: matching.some((a) => a.can_resolve),
        canReject: matching.some((a) => a.can_reject),
      };
    },
    [authorityAssignments]
  );

  const fetchIssueReports = useCallback(
    async (issueId: string): Promise<AuthorityIssueReportSummary[]> => {
      if (typeof supabase.rpc !== 'function') return [];
      const { data, error: rpcErr } = await supabase.rpc('authority_get_issue_reports', {
        p_issue_id: issueId,
      });
      if (rpcErr || !Array.isArray(data)) return [];
      return data as AuthorityIssueReportSummary[];
    },
    []
  );

  const getSignedMediaUrl = useCallback(async (storagePath: string): Promise<string | null> => {
    try {
      const { data, error: signErr } = await supabase.storage
        .from('issue-media')
        .createSignedUrl(storagePath, 3600);
      if (signErr || !data?.signedUrl) return null;
      return data.signedUrl;
    } catch {
      return null;
    }
  }, []);

  const transitionIssueStatus = useCallback(
    async ({
      issueId,
      action,
      note,
      dueAt,
      resolutionFile,
    }: {
      issueId: string;
      action: 'verify' | 'assign' | 'start_progress' | 'progress_note' | 'resolve' | 'reject';
      note?: string | null;
      dueAt?: string | null;
      resolutionFile?: File | null;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!profile || typeof supabase.rpc !== 'function') {
        return { ok: false, error: 'Workflow RPC unavailable.' };
      }

      let storagePath: string | null = null;
      if (action === 'resolve' && resolutionFile) {
        const upRes = await uploadResolutionPhoto(profile.id, resolutionFile);
        if ('error' in upRes) {
          return { ok: false, error: upRes.error };
        }
        storagePath = upRes.storagePath;
      }

      const { error: rpcErr } = await supabase.rpc('transition_issue_status', {
        p_issue_id: issueId,
        p_action: action,
        p_note: note?.trim() || null,
        p_department_id: null,
        p_assigned_to: null,
        p_due_at: dueAt || null,
        p_resolution_storage_path: storagePath,
      });

      if (rpcErr) {
        return { ok: false, error: rpcErr.message };
      }

      await refreshAll();
      return { ok: true };
    },
    [profile, refreshAll]
  );

  return (
    <AuthorityContext.Provider
      value={{
        issues,
        categories,
        departments,
        cities,
        media,
        statusHistory,
        assignments: authorityAssignments,
        tileUrl,
        tileAttribution,
        loading,
        error,
        backendReady,
        priorityBackendReady,
        globalSearch,
        setGlobalSearch,
        refreshAll,
        getPermissionsForIssue,
        fetchIssueReports,
        getSignedMediaUrl,
        transitionIssueStatus,
      }}
    >
      {children}
    </AuthorityContext.Provider>
  );
}

export function useAuthorityData(): AuthorityContextValue {
  const ctx = useContext(AuthorityContext);
  if (!ctx) {
    throw new Error('useAuthorityData must be used within AuthorityProvider');
  }
  return ctx;
}
