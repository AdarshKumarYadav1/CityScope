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
import type {
  CategoryRow,
  CityRow,
  DepartmentRow,
  EnrichedIssue,
  IssueRow,
  MediaRow,
  NotificationRow,
  ProfileRow,
  ReportRow,
  SettingRow,
  StatusHistoryRow,
} from '../types/database';

interface CityScopeDataValue {
  cities: CityRow[];
  categories: CategoryRow[];
  departments: DepartmentRow[];
  settingsMap: Record<string, SettingRow>;
  issues: EnrichedIssue[];
  reports: ReportRow[];
  media: MediaRow[];
  statusHistory: StatusHistoryRow[];
  profilesById: Record<string, ProfileRow>;
  notifications: NotificationRow[];
  unreadCount: number;
  realtimeConnected: boolean;
  activeCityId: string;
  setActiveCityId: (cityId: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  updateIssueAttributes: (
    issueId: string,
    patch: { department_id?: string | null; severity_override?: number | null }
  ) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  getSignedMediaUrl: (storagePath: string) => Promise<string | null>;
}

const CityScopeDataContext = createContext<CityScopeDataValue | null>(null);

export function CityScopeDataProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth();

  const [cities, setCities] = useState<CityRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [settingsMap, setSettingsMap] = useState<Record<string, SettingRow>>({});
  const [rawIssues, setRawIssues] = useState<IssueRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryRow[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, ProfileRow>>({});
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [activeCityId, setActiveCityId] = useState<string>('all');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!session || profile?.role !== 'admin') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [
        citiesRes,
        categoriesRes,
        departmentsRes,
        settingsRes,
        issuesRes,
        reportsRes,
        mediaRes,
        historyRes,
        profilesRes,
        notifRes,
      ] = await Promise.all([
        supabase.from('cities').select('*').order('name_en', { ascending: true }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('departments').select('*').order('name_en', { ascending: true }),
        supabase.from('settings').select('*'),
        supabase.from('issues').select('*').order('created_at', { ascending: false }),
        supabase.from('reports').select('*').order('created_at', { ascending: true }),
        supabase.from('media').select('*').order('created_at', { ascending: true }),
        supabase.from('status_history').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, full_name, role, language, created_at'),
        supabase
          .from('notifications')
          .select('*')
          .eq('user_id', profile.id)
          .order('created_at', { ascending: false }),
      ]);

      const firstErr =
        citiesRes.error ??
        categoriesRes.error ??
        departmentsRes.error ??
        settingsRes.error ??
        issuesRes.error ??
        reportsRes.error ??
        mediaRes.error ??
        historyRes.error ??
        profilesRes.error ??
        notifRes.error;

      if (firstErr) {
        setError(firstErr.message || 'Failed to load dashboard data.');
      }

      const loadedCities = (citiesRes.data ?? []) as CityRow[];
      setCities(loadedCities);
      setCategories((categoriesRes.data ?? []) as CategoryRow[]);
      setDepartments((departmentsRes.data ?? []) as DepartmentRow[]);

      const nextSettings: Record<string, SettingRow> = {};
      for (const row of (settingsRes.data ?? []) as SettingRow[]) {
        nextSettings[row.key] = row;
      }
      setSettingsMap(nextSettings);

      setRawIssues((issuesRes.data ?? []) as IssueRow[]);
      setReports((reportsRes.data ?? []) as ReportRow[]);
      setMedia((mediaRes.data ?? []) as MediaRow[]);
      setStatusHistory((historyRes.data ?? []) as StatusHistoryRow[]);

      const pMap: Record<string, ProfileRow> = {};
      for (const p of (profilesRes.data ?? []) as ProfileRow[]) {
        pMap[p.id] = p;
      }
      setProfilesById(pMap);

      setNotifications((notifRes.data ?? []) as NotificationRow[]);

      // Default active city to Bhopal (initial city per specification) if not yet chosen
      setActiveCityId((prev) => {
        if (prev !== 'all' && loadedCities.some((c) => c.id === prev)) return prev;
        const bhopal = loadedCities.find(
          (c) => c.is_active && c.name_en.toLowerCase() === 'bhopal'
        );
        if (bhopal) return bhopal.id;
        const firstActive = loadedCities.find((c) => c.is_active);
        return firstActive ? firstActive.id : 'all';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch data from Supabase.');
    } finally {
      setLoading(false);
    }
  }, [session, profile]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Supabase Realtime subscription for admin notifications
  useEffect(() => {
    if (!session || profile?.role !== 'admin') return;
    if (typeof supabase.channel !== 'function') return;

    const channel = supabase
      .channel(`admin-notifications-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const nextRow = payload.new as NotificationRow;
            setNotifications((prev) => [nextRow, ...prev.filter((n) => n.id !== nextRow.id)]);
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as NotificationRow;
            setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setNotifications((prev) => prev.filter((n) => n.id !== removed.id));
            }
          }
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeConnected(false);
      if (typeof supabase.removeChannel === 'function') {
        void supabase.removeChannel(channel);
      }
    };
  }, [session, profile]);

  const issues = useMemo<EnrichedIssue[]>(() => {
    const categoryMap = new Map<string, CategoryRow>();
    for (const c of categories) categoryMap.set(c.id, c);

    const reportsByIssue = new Map<string, ReportRow[]>();
    for (const r of reports) {
      const list = reportsByIssue.get(r.issue_id) ?? [];
      list.push(r);
      reportsByIssue.set(r.issue_id, list);
    }

    return rawIssues.map((issue) => {
      const coords = parsePostgisPoint(issue.location);
      const cat = categoryMap.get(issue.category_id);
      const issueReports = reportsByIssue.get(issue.id) ?? [];
      const reportCount = issueReports.length;
      const supporterCount = issueReports.filter((r) => r.kind === 'support').length;
      const totalPeopleAffected = issueReports.reduce((sum, r) => sum + (r.people_affected || 0), 0);
      const avgUrgency =
        reportCount > 0
          ? issueReports.reduce((sum, r) => sum + (r.urgency || 0), 0) / reportCount
          : null;
      const originalReport =
        issueReports.find((r) => r.kind === 'original') ?? issueReports[0] ?? null;

      return {
        id: issue.id,
        city_id: issue.city_id,
        category_id: issue.category_id,
        title: issue.title,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        location_name: issue.location_name,
        locality: issue.locality,
        status: issue.status,
        severity_override: issue.severity_override,
        effective_severity: issue.severity_override ?? cat?.default_severity ?? 3,
        department_id: issue.department_id,
        rejection_reason: issue.rejection_reason,
        resolution_note: issue.resolution_note,
        created_by: issue.created_by,
        created_at: issue.created_at,
        verified_at: issue.verified_at,
        resolved_at: issue.resolved_at,
        is_demo: issue.is_demo,
        report_count: reportCount,
        supporter_count: supporterCount,
        total_people_affected: totalPeopleAffected,
        avg_urgency: avgUrgency,
        original_description: originalReport?.description ?? null,
        // Priority score is not computed client-side; awaits Phase 5 backend RPC/view.
        priority_score: null,
        priority_level: null,
      };
    });
  }, [rawIssues, categories, reports]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications]
  );

  const updateIssueAttributes = useCallback(
    async (
      issueId: string,
      patch: { department_id?: string | null; severity_override?: number | null }
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const { error: updateErr } = await supabase
          .from('issues')
          .update(patch)
          .eq('id', issueId);

        if (updateErr) {
          return { ok: false, error: updateErr.message };
        }

        setRawIssues((prev) =>
          prev.map((row) => (row.id === issueId ? { ...row, ...patch } : row))
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to update issue.',
        };
      }
    },
    []
  );

  const markNotificationRead = useCallback(async (notificationId: string) => {
    const readAt = new Date().toISOString();
    try {
      const { error: updErr } = await supabase
        .from('notifications')
        .update({ read_at: readAt })
        .eq('id', notificationId);

      if (!updErr) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, read_at: readAt } : n))
        );
      }
    } catch {
      // Ignore network errors on optimistic read action
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    if (!profile) return;
    const unreadIds = notifications.filter((n) => !n.read_at).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const readAt = new Date().toISOString();
    try {
      const { error: updErr } = await supabase
        .from('notifications')
        .update({ read_at: readAt })
        .eq('user_id', profile.id)
        .is('read_at', null);

      if (!updErr) {
        setNotifications((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: readAt })));
      }
    } catch {
      // Ignore
    }
  }, [notifications, profile]);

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

  return (
    <CityScopeDataContext.Provider
      value={{
        cities,
        categories,
        departments,
        settingsMap,
        issues,
        reports,
        media,
        statusHistory,
        profilesById,
        notifications,
        unreadCount,
        realtimeConnected,
        activeCityId,
        setActiveCityId,
        globalSearch,
        setGlobalSearch,
        loading,
        error,
        refreshAll,
        updateIssueAttributes,
        markNotificationRead,
        markAllNotificationsRead,
        getSignedMediaUrl,
      }}
    >
      {children}
    </CityScopeDataContext.Provider>
  );
}

export function useCityScopeData(): CityScopeDataValue {
  const ctx = useContext(CityScopeDataContext);
  if (!ctx) throw new Error('useCityScopeData must be used within CityScopeDataProvider');
  return ctx;
}
