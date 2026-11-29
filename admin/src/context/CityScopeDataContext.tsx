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
import {
  isMissingColumnOrTableError,
  isRpcMissingError,
  uploadResolutionPhoto,
} from '../lib/rpcHelpers';
import type {
  AdminAccountRow,
  AuditLogRow,
  AuthorityAssignmentRow,
  CategoryRow,
  CityRow,
  DepartmentRow,
  EnrichedIssue,
  IssueRow,
  MediaRow,
  NotificationRow,
  PriorityBreakdown,
  PriorityLevel,
  PriorityLevelsSetting,
  PriorityScoringCapsSetting,
  PriorityScoringWeightsSetting,
  ProfileRow,
  ReportRow,
  SettingRow,
  StatusHistoryRow,
  UserRole,
} from '../types/database';

interface AdminPriorityRpcRow {
  issue_id: string;
  priority_score: number;
  priority_level: PriorityLevel;
  is_overdue: boolean;
  priority_breakdown: PriorityBreakdown | null;
  orig_urgency?: number | null;
  updated_at?: string | null;
}

export type WorkflowAction = 'verify' | 'assign' | 'start_progress' | 'resolve' | 'reject' | 'reopen';

interface TransitionIssueParams {
  issueId: string;
  action: WorkflowAction;
  departmentId?: string | null;
  assignedTo?: string | null;
  note?: string | null;
  dueAt?: string | null;
  resolutionFile?: File | null;
}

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
  accounts: AdminAccountRow[];
  authorityAssignments: AuthorityAssignmentRow[];
  auditLogs: AuditLogRow[];
  notifications: NotificationRow[];
  unreadCount: number;
  realtimeConnected: boolean;
  workflowRpcAvailable: boolean;
  adminBackendReady: boolean;
  priorityBackendReady: boolean;
  activeCityId: string;
  setActiveCityId: (cityId: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  updatePriorityScoringConfig: (params: {
    weights: PriorityScoringWeightsSetting;
    caps: PriorityScoringCapsSetting;
    levels: PriorityLevelsSetting;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateIssueAttributes: (
    issueId: string,
    patch: { department_id?: string | null; severity_override?: number | null }
  ) => Promise<{ ok: boolean; error?: string }>;
  transitionIssueStatus: (params: TransitionIssueParams) => Promise<{ ok: boolean; error?: string }>;
  assignIssueOfficer: (params: {
    issueId: string;
    departmentId: string | null;
    assignedTo: string | null;
    dueAt?: string | null;
    note?: string | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateAccount: (params: {
    userId: string;
    role?: UserRole;
    isActive?: boolean;
    fullName?: string;
    phone?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  upsertAuthorityAssignment: (params: {
    userId: string;
    departmentId: string;
    cityId: string | null;
    canVerify: boolean;
    canAssign: boolean;
    canResolve: boolean;
    canReject: boolean;
    isActive: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  provisionAuthority: (params: {
    mode: 'create' | 'promote';
    email: string;
    password?: string;
    fullName: string;
    phone?: string;
    departmentId: string;
    cityId: string | null;
    canVerify: boolean;
    canAssign: boolean;
    canResolve: boolean;
    canReject: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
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
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [authorityAssignments, setAuthorityAssignments] = useState<AuthorityAssignmentRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [workflowRpcAvailable, setWorkflowRpcAvailable] = useState<boolean>(
    () => typeof supabase.rpc === 'function'
  );
  const [adminBackendReady, setAdminBackendReady] = useState<boolean>(
    () => typeof supabase.rpc === 'function'
  );
  const [priorityBackendReady, setPriorityBackendReady] = useState<boolean>(false);
  const [priorityByIssueId, setPriorityByIssueId] = useState<Record<string, AdminPriorityRpcRow>>(
    {}
  );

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
      const profilesPromise = supabase
        .from('profiles')
        .select('id, full_name, role, language, phone, is_active, created_at')
        .then(async (res) => {
          if (res.error && isMissingColumnOrTableError(res.error)) {
            return supabase
              .from('profiles')
              .select('id, full_name, role, language, created_at');
          }
          return res;
        });

      const assignmentsPromise = Promise.resolve(
        supabase.from('authority_assignments').select('*').order('created_at', { ascending: false })
      )
        .then((r) => r as { data: AuthorityAssignmentRow[] | null; error: { message?: string } | null })
        .catch(() => ({ data: [] as AuthorityAssignmentRow[], error: null }));

      const auditBase = supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });
      const auditPromise = Promise.resolve(
        typeof (auditBase as unknown as { limit?: (n: number) => unknown }).limit === 'function'
          ? (auditBase as unknown as { limit: (n: number) => unknown }).limit(100)
          : auditBase
      )
        .then((r) => r as { data: AuditLogRow[] | null; error: { message?: string } | null })
        .catch(() => ({ data: [] as AuditLogRow[], error: null }));

      const accountsPromise =
        typeof supabase.rpc === 'function'
          ? supabase.rpc('admin_list_accounts')
          : Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'No rpc' } });

      const priorityPromise =
        typeof supabase.rpc === 'function'
          ? supabase.rpc('admin_list_issues_with_priority')
          : Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'No rpc' } });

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
        assignRes,
        auditRes,
        accountsRes,
        priorityRes,
      ] = await Promise.all([
        supabase.from('cities').select('*').order('name_en', { ascending: true }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('departments').select('*').order('name_en', { ascending: true }),
        supabase.from('settings').select('*'),
        supabase.from('issues').select('*').order('created_at', { ascending: false }),
        supabase.from('reports').select('*').order('created_at', { ascending: true }),
        supabase.from('media').select('*').order('created_at', { ascending: true }),
        supabase.from('status_history').select('*').order('created_at', { ascending: false }),
        profilesPromise,
        supabase
          .from('notifications')
          .select('*')
          .eq('user_id', profile.id)
          .order('created_at', { ascending: false }),
        assignmentsPromise,
        auditPromise,
        accountsPromise,
        priorityPromise,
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

      const loadedIssues = (issuesRes.data ?? []) as IssueRow[];
      const loadedReports = (reportsRes.data ?? []) as ReportRow[];
      setRawIssues(loadedIssues);
      setReports(loadedReports);
      setMedia((mediaRes.data ?? []) as MediaRow[]);
      setStatusHistory((historyRes.data ?? []) as StatusHistoryRow[]);

      const profileRows = Array.isArray(profilesRes.data)
        ? (profilesRes.data as ProfileRow[])
        : [];
      const pMap: Record<string, ProfileRow> = {};
      for (const p of profileRows) {
        pMap[p.id] = p;
      }
      setProfilesById(pMap);

      setNotifications((notifRes.data ?? []) as NotificationRow[]);

      if (!assignRes.error) {
        setAuthorityAssignments((assignRes.data ?? []) as AuthorityAssignmentRow[]);
      } else {
        setAuthorityAssignments([]);
      }

      if (!auditRes.error) {
        setAuditLogs((auditRes.data ?? []) as AuditLogRow[]);
      } else {
        setAuditLogs([]);
      }

      if (!priorityRes.error && Array.isArray(priorityRes.data)) {
        const prioMap: Record<string, AdminPriorityRpcRow> = {};
        for (const row of priorityRes.data as AdminPriorityRpcRow[]) {
          prioMap[row.issue_id] = row;
        }
        setPriorityByIssueId(prioMap);
        setPriorityBackendReady(true);
      } else {
        setPriorityByIssueId({});
        setPriorityBackendReady(false);
      }

      if (!accountsRes.error && Array.isArray(accountsRes.data)) {
        setAccounts(accountsRes.data as AdminAccountRow[]);
        setAdminBackendReady(true);
        setWorkflowRpcAvailable(true);
      } else {
        if (isRpcMissingError(accountsRes.error)) {
          setAdminBackendReady(false);
          if (typeof supabase.rpc !== 'function') {
            setWorkflowRpcAvailable(false);
          }
        }
        // Fallback summary derived cleanly from readable profiles & reports
        const reportCounts = new Map<string, number>();
        for (const r of loadedReports) {
          reportCounts.set(r.user_id, (reportCounts.get(r.user_id) ?? 0) + 1);
        }
        setAccounts(
          profileRows.map((p) => ({
            id: p.id,
            email: null,
            full_name: p.full_name,
            role: p.role,
            phone: p.phone ?? null,
            language: p.language,
            is_active: p.is_active ?? true,
            created_at: p.created_at ?? new Date().toISOString(),
            report_count: reportCounts.get(p.id) ?? 0,
          }))
        );
      }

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

      const prio = priorityByIssueId[issue.id];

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
        assigned_to: issue.assigned_to ?? null,
        assigned_at: issue.assigned_at ?? null,
        in_progress_at: issue.in_progress_at ?? null,
        due_at: issue.due_at ?? null,
        rejection_reason: issue.rejection_reason,
        resolution_note: issue.resolution_note,
        created_by: issue.created_by,
        created_at: issue.created_at,
        updated_at: prio?.updated_at ?? issue.updated_at ?? issue.created_at,
        verified_at: issue.verified_at,
        resolved_at: issue.resolved_at,
        is_demo: issue.is_demo,
        report_count: reportCount,
        supporter_count: supporterCount,
        total_people_affected: totalPeopleAffected,
        orig_urgency: prio?.orig_urgency ?? originalReport?.urgency ?? null,
        avg_urgency: avgUrgency,
        original_description: originalReport?.description ?? null,
        priority_score:
          prio && typeof prio.priority_score === 'number' ? Number(prio.priority_score) : null,
        priority_level: prio?.priority_level ?? null,
        is_overdue: prio?.is_overdue ?? false,
        priority_breakdown: prio?.priority_breakdown ?? null,
      };
    });
  }, [rawIssues, categories, reports, priorityByIssueId]);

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

  const transitionIssueStatus = useCallback(
    async ({
      issueId,
      action,
      departmentId,
      assignedTo,
      note,
      dueAt,
      resolutionFile,
    }: TransitionIssueParams): Promise<{ ok: boolean; error?: string }> => {
      if (!profile || typeof supabase.rpc !== 'function') {
        setWorkflowRpcAvailable(false);
        return { ok: false, error: 'Workflow RPC unavailable.' };
      }

      try {
        let storagePath: string | null = null;
        if (action === 'resolve' && resolutionFile) {
          const uploadRes = await uploadResolutionPhoto(profile.id, resolutionFile);
          if ('error' in uploadRes) {
            return { ok: false, error: uploadRes.error };
          }
          storagePath = uploadRes.storagePath;
        }

        const { error: rpcErr } = await supabase.rpc('transition_issue_status', {
          p_issue_id: issueId,
          p_action: action,
          p_note: note?.trim() || null,
          p_department_id: departmentId || null,
          p_assigned_to: assignedTo || null,
          p_due_at: dueAt || null,
          p_resolution_storage_path: storagePath,
        });

        if (rpcErr) {
          if (isRpcMissingError(rpcErr)) {
            setWorkflowRpcAvailable(false);
          }
          return { ok: false, error: rpcErr.message };
        }

        await refreshAll();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to transition issue status.',
        };
      }
    },
    [profile, refreshAll]
  );

  const assignIssueOfficer = useCallback(
    async ({
      issueId,
      departmentId,
      assignedTo,
      dueAt,
      note,
    }: {
      issueId: string;
      departmentId: string | null;
      assignedTo: string | null;
      dueAt?: string | null;
      note?: string | null;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (typeof supabase.rpc !== 'function') {
        return updateIssueAttributes(issueId, { department_id: departmentId });
      }

      const { error: rpcErr } = await supabase.rpc('admin_assign_issue', {
        p_issue_id: issueId,
        p_department_id: departmentId,
        p_assigned_to: assignedTo,
        p_due_at: dueAt || null,
        p_note: note?.trim() || null,
      });

      if (rpcErr) {
        if (isRpcMissingError(rpcErr)) {
          return updateIssueAttributes(issueId, { department_id: departmentId });
        }
        return { ok: false, error: rpcErr.message };
      }

      await refreshAll();
      return { ok: true };
    },
    [refreshAll, updateIssueAttributes]
  );

  const updateAccount = useCallback(
    async ({
      userId,
      role,
      isActive,
      fullName,
      phone,
    }: {
      userId: string;
      role?: UserRole;
      isActive?: boolean;
      fullName?: string;
      phone?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (typeof supabase.rpc !== 'function') {
        return { ok: false, error: 'Account RPC unavailable.' };
      }

      const { error: rpcErr } = await supabase.rpc('admin_update_account', {
        p_target_user_id: userId,
        p_role: role ?? null,
        p_is_active: typeof isActive === 'boolean' ? isActive : null,
        p_full_name: fullName ?? null,
        p_phone: phone ?? null,
      });

      if (rpcErr) {
        return { ok: false, error: rpcErr.message };
      }

      await refreshAll();
      return { ok: true };
    },
    [refreshAll]
  );

  const upsertAuthorityAssignment = useCallback(
    async ({
      userId,
      departmentId,
      cityId,
      canVerify,
      canAssign,
      canResolve,
      canReject,
      isActive,
    }: {
      userId: string;
      departmentId: string;
      cityId: string | null;
      canVerify: boolean;
      canAssign: boolean;
      canResolve: boolean;
      canReject: boolean;
      isActive: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (typeof supabase.rpc !== 'function') {
        return { ok: false, error: 'Assignment RPC unavailable.' };
      }

      void canAssign;
      const { error: rpcErr } = await supabase.rpc('admin_upsert_authority_assignment', {
        p_user_id: userId,
        p_department_id: departmentId,
        p_city_id: cityId,
        p_can_verify: canVerify,
        p_can_resolve: canResolve,
        p_can_reject: canReject,
        p_is_active: isActive,
      });

      if (rpcErr) {
        return { ok: false, error: rpcErr.message };
      }

      await refreshAll();
      return { ok: true };
    },
    [refreshAll]
  );

  const provisionAuthority = useCallback(
    async ({
      mode,
      email,
      password,
      fullName,
      phone,
      departmentId,
      cityId,
      canVerify,
      canAssign,
      canResolve,
      canReject,
    }: {
      mode: 'create' | 'promote';
      email: string;
      password?: string;
      fullName: string;
      phone?: string;
      departmentId: string;
      cityId: string | null;
      canVerify: boolean;
      canAssign: boolean;
      canResolve: boolean;
      canReject: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (mode === 'create') {
        if (typeof supabase.functions?.invoke !== 'function') {
          return { ok: false, error: 'Edge Functions client unavailable.' };
        }
        const { data, error: fnErr } = await supabase.functions.invoke('admin-manage-users', {
          body: {
            action: 'create_authority',
            email: email.trim(),
            password,
            full_name: fullName.trim(),
            phone: phone?.trim() || null,
            department_id: departmentId,
            city_id: cityId,
            can_verify: canVerify,
            can_assign: canAssign,
            can_resolve: canResolve,
            can_reject: canReject,
          },
        });

        if (fnErr || !data?.ok) {
          return {
            ok: false,
            error:
              (data as { error?: string } | null)?.error ??
              fnErr?.message ??
              'Unable to create authority account.',
          };
        }

        await refreshAll();
        return { ok: true };
      }

      if (typeof supabase.rpc !== 'function') {
        return { ok: false, error: 'RPC client unavailable.' };
      }

      const { data: userId, error: promoteErr } = await supabase.rpc(
        'admin_provision_authority_by_email',
        {
          p_email: email.trim(),
          p_department_id: departmentId,
          p_city_id: cityId,
          p_can_verify: canVerify,
          p_can_resolve: canResolve,
          p_can_reject: canReject,
        }
      );

      if (promoteErr || !userId) {
        return {
          ok: false,
          error: promoteErr?.message ?? 'User with that email was not found.',
        };
      }

      const trimmedName = fullName.trim();
      const trimmedPhone = phone?.trim() || '';
      if (trimmedName || trimmedPhone) {
        await supabase.rpc('admin_update_account', {
          p_user_id: String(userId),
          p_full_name: trimmedName || null,
          p_phone: trimmedPhone || null,
        });
      }

      await refreshAll();
      return { ok: true };
    },
    [refreshAll]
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

  const updatePriorityScoringConfig = useCallback(
    async (params: {
      weights: PriorityScoringWeightsSetting;
      caps: PriorityScoringCapsSetting;
      levels: PriorityLevelsSetting;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (typeof supabase.rpc !== 'function') {
        return { ok: false, error: 'RPC unavailable.' };
      }
      const { error: rpcErr } = await supabase.rpc('admin_update_priority_config', {
        p_weights: params.weights,
        p_caps: params.caps,
        p_levels: params.levels,
      });
      if (rpcErr) {
        return { ok: false, error: rpcErr.message };
      }
      await refreshAll();
      return { ok: true };
    },
    [refreshAll]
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
        accounts,
        authorityAssignments,
        auditLogs,
        notifications,
        unreadCount,
        realtimeConnected,
        workflowRpcAvailable,
        adminBackendReady,
        priorityBackendReady,
        activeCityId,
        setActiveCityId,
        globalSearch,
        setGlobalSearch,
        loading,
        error,
        refreshAll,
        updateIssueAttributes,
        transitionIssueStatus,
        assignIssueOfficer,
        updateAccount,
        upsertAuthorityAssignment,
        provisionAuthority,
        updatePriorityScoringConfig,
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
