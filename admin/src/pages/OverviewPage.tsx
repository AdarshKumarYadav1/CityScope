import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FileWarning,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCityScopeData } from '../context/CityScopeDataContext';
import {
  formatDateTime,
  formatRelativePending,
  getDaysPending,
  getLocalizedName,
} from '../lib/format';
import { compareByPriorityQueue } from '../lib/priority';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../components/ui/Badges';
import { CardGridSkeleton, EmptyState, ErrorBanner, TableSkeleton } from '../components/ui/States';
import { LeafletIssueMap } from '../components/map/LeafletIssueMap';
import { AnalyticsCharts } from '../components/analytics/AnalyticsCharts';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../types/database';

type SortKey =
  | 'priority_desc'
  | 'created_desc'
  | 'reports_desc'
  | 'affected_desc'
  | 'severity_desc'
  | 'oldest_first';

const PAGE_SIZE = 8;

export function OverviewPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const { profile, session } = useAuth();
  const {
    cities,
    categories,
    departments,
    settingsMap,
    issues,
    statusHistory,
    profilesById,
    accounts,
    activeCityId,
    setActiveCityId,
    globalSearch,
    priorityBackendReady,
    loading,
    error,
    refreshAll,
  } = useCityScopeData();

  const [localSearch, setLocalSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [sortBy, setSortBy] = useState<SortKey>('priority_desc');
  const [page, setPage] = useState(1);
  const [mapCategoryFilter, setMapCategoryFilter] = useState<string>('all');
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);

  const displayName = profile?.full_name || session?.user.email || t('common.admin');

  const categoriesById = useMemo(() => {
    const map: Record<string, CategoryRow> = {};
    for (const c of categories) map[c.id] = c;
    return map;
  }, [categories]);

  const departmentsById = useMemo(() => {
    const map: Record<string, DepartmentRow> = {};
    for (const d of departments) map[d.id] = d;
    return map;
  }, [departments]);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? null,
    [cities, activeCityId]
  );

  const cityScopedIssues = useMemo(() => {
    if (activeCityId === 'all') return issues;
    return issues.filter((i) => i.city_id === activeCityId);
  }, [issues, activeCityId]);

  const kpis = useMemo(() => {
    const total = cityScopedIssues.length;
    const pending = cityScopedIssues.filter((i) => i.status === 'reported').length;
    const verified = cityScopedIssues.filter((i) => i.status === 'verified').length;
    const inProgress = cityScopedIssues.filter((i) => i.status === 'in_progress').length;
    const resolved = cityScopedIssues.filter((i) => i.status === 'resolved').length;
    const highSeverityOpen = cityScopedIssues.filter(
      (i) => i.status !== 'resolved' && i.status !== 'rejected' && i.effective_severity >= 4
    ).length;
    const critical = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'critical').length
      : null;
    const highPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'high').length
      : null;
    const mediumPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'medium').length
      : null;
    const lowPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'low').length
      : null;
    const overdueCount = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.is_overdue).length
      : null;

    const citizenCount = accounts.filter((a) => a.role === 'citizen').length;
    const authorityCount = accounts.filter((a) => a.role === 'authority').length;

    return {
      total,
      pending,
      verified,
      inProgress,
      resolved,
      highSeverityOpen,
      critical,
      highPriority,
      mediumPriority,
      lowPriority,
      overdueCount,
      citizenCount,
      authorityCount,
    };
  }, [cityScopedIssues, accounts, priorityBackendReady]);

  const filteredQueue = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    const list = cityScopedIssues.filter((issue) => {
      if (categoryFilter !== 'all' && issue.category_id !== categoryFilter) return false;
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && issue.priority_level !== priorityFilter) return false;
      if (q) {
        const hay = [
          issue.id,
          issue.title,
          issue.locality ?? '',
          issue.location_name ?? '',
          getLocalizedName(categoriesById[issue.category_id], lang),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'priority_desc') {
        return compareByPriorityQueue(a, b);
      }
      if (sortBy === 'reports_desc') {
        return b.report_count - a.report_count || b.total_people_affected - a.total_people_affected;
      }
      if (sortBy === 'affected_desc') {
        return b.total_people_affected - a.total_people_affected || b.report_count - a.report_count;
      }
      if (sortBy === 'severity_desc') {
        return b.effective_severity - a.effective_severity || b.report_count - a.report_count;
      }
      if (sortBy === 'oldest_first') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return sorted;
  }, [
    cityScopedIssues,
    localSearch,
    globalSearch,
    categoryFilter,
    statusFilter,
    priorityFilter,
    sortBy,
    categoriesById,
    lang,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredQueue.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedQueue = filteredQueue.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const mapIssues = useMemo(() => {
    return cityScopedIssues.filter((i) => {
      if (i.status === 'resolved' || i.status === 'rejected') return false;
      if (mapCategoryFilter !== 'all' && i.category_id !== mapCategoryFilter) return false;
      return true;
    });
  }, [cityScopedIssues, mapCategoryFilter]);

  const tileUrl =
    typeof settingsMap.map_tile_url?.value === 'string'
      ? settingsMap.map_tile_url.value
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const tileAttribution =
    typeof settingsMap.map_tile_attribution?.value === 'string'
      ? settingsMap.map_tile_attribution.value
      : '© OpenStreetMap contributors';

  const recentActivity = useMemo(() => {
    const issueMap = new Map<string, EnrichedIssue>();
    for (const i of cityScopedIssues) issueMap.set(i.id, i);

    if (statusHistory.length > 0) {
      return statusHistory
        .filter((h) => issueMap.has(h.issue_id))
        .slice(0, 8)
        .map((h) => {
          const issue = issueMap.get(h.issue_id)!;
          const actor = profilesById[h.changed_by]?.full_name ?? null;
          return {
            id: h.id,
            issue,
            toStatus: h.to_status as IssueStatus,
            fromStatus: h.from_status,
            actor,
            timestamp: h.created_at,
          };
        });
    }

    return cityScopedIssues.slice(0, 6).map((issue) => ({
      id: `issue-${issue.id}`,
      issue,
      toStatus: issue.status,
      fromStatus: null,
      actor: profilesById[issue.created_by]?.full_name ?? null,
      timestamp: issue.created_at,
    }));
  }, [cityScopedIssues, statusHistory, profilesById]);

  const kpiCards = [
    {
      label: t('dashboard.kpi.total'),
      value: String(kpis.total),
      sub: t('dashboard.kpi.totalSub'),
      icon: Layers,
      accent: 'text-[#303D3A] bg-[#EFE7D6] dark:text-[#F4EFE3] dark:bg-[#242E2B]',
    },
    {
      label: t('dashboard.kpi.pending'),
      value: String(kpis.pending),
      sub: t('dashboard.kpi.pendingSub'),
      icon: Clock,
      accent: 'text-[#7A5714] bg-[#FAF0CE] dark:text-[#F1D995] dark:bg-[#3A2F16]',
    },
    {
      label: t('dashboard.kpi.verified'),
      value: String(kpis.verified),
      sub: t('dashboard.kpi.verifiedSub'),
      icon: ShieldCheck,
      accent: 'text-[#3B4B85] bg-[#E6ECFA] dark:text-[#A9B6E8] dark:bg-[#232B47]',
    },
    {
      label: t('dashboard.kpi.inProgress'),
      value: String(kpis.inProgress),
      sub: t('dashboard.kpi.inProgressSub'),
      icon: Wrench,
      accent: 'text-[#59367B] bg-[#EDE4F6] dark:text-[#C9B3E3] dark:bg-[#312145]',
    },
    {
      label: t('dashboard.kpi.resolved'),
      value: String(kpis.resolved),
      sub: t('dashboard.kpi.resolvedSub'),
      icon: CheckCircle2,
      accent: 'text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]',
    },
    {
      label: t('dashboard.kpi.critical'),
      value: kpis.critical !== null ? String(kpis.critical) : '—',
      sub:
        kpis.critical !== null
          ? t('dashboard.kpi.severityHighSub')
          : `${t('dashboard.kpi.criticalSub')} (${kpis.highSeverityOpen} ≥4/5)`,
      icon: AlertOctagon,
      accent: 'text-[#963626] bg-[#FBE4DF] dark:text-[#E88D75] dark:bg-[#40211D]',
    },
    {
      label: t('dashboard.kpi.citizens'),
      value: String(kpis.citizenCount),
      sub: t('dashboard.kpi.citizensSub'),
      icon: Users,
      accent: 'text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]',
    },
    {
      label: t('dashboard.kpi.authorities'),
      value: String(kpis.authorityCount),
      sub: t('dashboard.kpi.authoritiesSub'),
      icon: ShieldCheck,
      accent: 'text-[#59367B] bg-[#EDE4F6] dark:text-[#C9B3E3] dark:bg-[#312145]',
    },
  ];

  const departmentStats = useMemo(() => {
    return departments.map((dept) => {
      const deptIssues = cityScopedIssues.filter((i) => i.department_id === dept.id);
      const open = deptIssues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected').length;
      const resolved = deptIssues.filter((i) => i.status === 'resolved').length;
      return { dept, total: deptIssues.length, open, resolved };
    });
  }, [departments, cityScopedIssues]);

  const cityStats = useMemo(() => {
    return cities
      .filter((c) => c.is_active)
      .map((city) => {
        const cIssues = issues.filter((i) => i.city_id === city.id);
        const open = cIssues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected').length;
        return { city, total: cIssues.length, open };
      });
  }, [cities, issues]);

  // Keep selected issue synced when data refreshes
  const activeDrawerIssue = useMemo(
    () => (selectedIssue ? issues.find((i) => i.id === selectedIssue.id) ?? selectedIssue : null),
    [issues, selectedIssue]
  );

  return (
    <div className="space-y-6">
      {/* Welcome / Command Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t('dashboard.welcome', { name: displayName })}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('dashboard.overviewSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/issues"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <span>{t('nav.issues')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {/* A. KPI Section */}
      {loading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <section aria-label="Key Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    {card.label}
                  </span>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${card.accent}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <div className="font-mono-num mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {card.value}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {card.sub}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* B0. Priority Overview Strip (Phase 5 Live Breakdown) */}
      {!loading && priorityBackendReady && (
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: t('priority.critical'), value: kpis.critical ?? 0, style: 'border-[#E88D75] bg-[#FBE4DF]/70 text-[#963626] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]' },
            { label: t('priority.high'), value: kpis.highPriority ?? 0, style: 'border-[#E8A975] bg-[#FCE9D8]/70 text-[#9A4B16] dark:bg-[#3E2716] dark:text-[#F3B583] dark:border-[#854D22]' },
            { label: t('priority.medium'), value: kpis.mediumPriority ?? 0, style: 'border-[#F1D995] bg-[#FAF0CE]/70 text-[#7A5714] dark:bg-[#3A2F16] dark:text-[#F1D995] dark:border-[#6E5824]' },
            { label: t('priority.low'), value: kpis.lowPriority ?? 0, style: 'border-[#9CD0B4] bg-[#DCEFE4]/70 text-[#1D5C48] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]' },
            { label: t('authority.kpiOverdue'), value: kpis.overdueCount ?? 0, style: 'border-[#E88D75] bg-[#FBE4DF]/70 text-[#963626] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]' },
          ].map((tile) => (
            <div key={tile.label} className={`rounded-xl border px-3.5 py-2.5 text-xs ${tile.style}`}>
              <div className="font-semibold">{tile.label}</div>
              <div className="font-mono-num text-xl font-bold mt-0.5">{tile.value}</div>
            </div>
          ))}
        </section>
      )}

      {/* B. Priority / Triage Queue */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('dashboard.priorityQueue.title')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('dashboard.priorityQueue.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t('common.search')}
                aria-label={t('common.search')}
                className="h-8 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#286D67] focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label={t('common.allCategories')}
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
            >
              <option value="all">{t('common.allCategories')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {getLocalizedName(cat, lang)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label={t('common.allStatuses')}
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
            >
              <option value="all">{t('common.allStatuses')}</option>
              {(['reported', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected'] as IssueStatus[]).map(
                (st) => (
                  <option key={st} value={st}>
                    {t(`status.${st}`)}
                  </option>
                )
              )}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as 'all' | PriorityLevel);
                setPage(1);
              }}
              aria-label={t('common.allPriorities')}
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
            >
              <option value="all">{t('common.allPriorities')}</option>
              {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {t(`priority.${lvl}`)}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label={t('dashboard.priorityQueue.sortBy')}
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
            >
              <option value="priority_desc">{t('dashboard.priorityQueue.sortOptions.priorityDesc')}</option>
              <option value="reports_desc">{t('dashboard.priorityQueue.sortOptions.reportsDesc')}</option>
              <option value="affected_desc">{t('dashboard.priorityQueue.sortOptions.affectedDesc')}</option>
              <option value="severity_desc">{t('dashboard.priorityQueue.sortOptions.severityDesc')}</option>
              <option value="oldest_first">{t('dashboard.priorityQueue.sortOptions.oldestFirst')}</option>
              <option value="created_desc">{t('dashboard.priorityQueue.sortOptions.createdDesc')}</option>
            </select>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : paginatedQueue.length === 0 ? (
          <EmptyState
            title={t('dashboard.priorityQueue.emptyTitle')}
            description={t('dashboard.priorityQueue.emptyBody')}
            icon={<FileWarning className="h-5 w-5" />}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2.5 px-4">{t('dashboard.priorityQueue.columns.issue')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.category')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.locality')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.priority')}</th>
                    <th scope="col" className="py-2.5 px-3 text-right">{t('dashboard.priorityQueue.columns.reports')}</th>
                    <th scope="col" className="py-2.5 px-3 text-right">{t('dashboard.priorityQueue.columns.affected')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.severity')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.pending')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.status')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.department')}</th>
                    <th scope="col" className="py-2.5 px-4 text-right">{t('dashboard.priorityQueue.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {paginatedQueue.map((issue) => {
                    const cat = categoriesById[issue.category_id];
                    const dept = issue.department_id ? departmentsById[issue.department_id] : null;
                    return (
                      <tr
                        key={issue.id}
                        onClick={() => setSelectedIssue(issue)}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition cursor-pointer"
                      >
                        <td className="py-3 px-4 max-w-[240px]">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {issue.title}
                          </div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            #{issue.id.slice(0, 8)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {getLocalizedName(cat, lang)}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400 max-w-[140px] truncate">
                          {issue.locality || issue.location_name || t('common.unspecified')}
                        </td>
                        <td className="py-3 px-3">
                          <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                          {issue.report_count}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                          {issue.total_people_affected}
                        </td>
                        <td className="py-3 px-3">
                          <SeverityMeter value={issue.effective_severity} />
                        </td>
                        <td className="py-3 px-3 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                          <span className="sr-only">
                            {getDaysPending(issue.created_at, issue.resolved_at)}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400 max-w-[150px] truncate">
                          {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIssue(issue);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>{t('common.viewDetails')}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {t('common.showingRange', {
                  start: (safePage - 1) * PAGE_SIZE + 1,
                  end: Math.min(safePage * PAGE_SIZE, filteredQueue.length),
                  total: filteredQueue.length,
                })}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45"
                >
                  {t('common.previous')}
                </button>
                <span className="font-mono-num px-2">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45"
                >
                  {t('common.next')}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* C & E: Geographic Intelligence Preview + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* C. Map Preview */}
        <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('dashboard.mapPreview.title')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('dashboard.mapPreview.subtitle')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={activeCityId}
                onChange={(e) => setActiveCityId(e.target.value)}
                aria-label={t('topbar.cityLabel')}
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
              >
                <option value="all">{t('common.allCities')}</option>
                {cities
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedName(c, lang)}
                    </option>
                  ))}
              </select>

              <select
                value={mapCategoryFilter}
                onChange={(e) => setMapCategoryFilter(e.target.value)}
                aria-label={t('common.allCategories')}
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-200 focus:border-[#286D67] focus:outline-none"
              >
                <option value="all">{t('common.allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedName(c, lang)}
                  </option>
                ))}
              </select>

              <Link
                to="/admin/map"
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#286D67] px-3 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] transition"
              >
                <span>{t('dashboard.mapPreview.openFullMap')}</span>
              </Link>
            </div>
          </div>

          <LeafletIssueMap
            issues={mapIssues}
            categoriesById={categoriesById}
            activeCity={activeCity}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            onSelectIssue={(issue) => setSelectedIssue(issue)}
            heightClassName="h-[320px]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#286D67] dark:text-teal-400" aria-hidden="true" />
              {t('map.visibleMarkers', {
                count: mapIssues.filter((i) => i.latitude !== null && i.longitude !== null).length,
              })}
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              {t('dashboard.mapPreview.heatmapNotice')}
            </span>
          </div>
        </section>

        {/* E. Recent Activity */}
        <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('dashboard.activity.title')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('dashboard.activity.subtitle')}
              </p>
            </div>
            <Activity className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState title={t('dashboard.activity.empty')} />
          ) : (
            <ol className="space-y-3 flex-1 overflow-y-auto">
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/60 p-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedIssue(item.issue)}
                      className="text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-[#286D67] dark:hover:text-teal-400 truncate block max-w-full cursor-pointer"
                    >
                      {item.issue.title}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <StatusBadge status={item.toStatus} />
                      {item.actor && <span>• {item.actor}</span>}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateTime(item.timestamp, lang)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* D. Analytics Section */}
      <section aria-label={t('nav.analytics')}>
        <AnalyticsCharts
          issues={cityScopedIssues}
          categories={categories}
          departments={departments}
          cities={cities}
          allIssues={issues}
          priorityBackendReady={priorityBackendReady}
          compact
        />
      </section>

      {/* D2. Department & City Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('dashboard.departmentBreakdown')}
            </h3>
            <Link
              to="/admin/accounts"
              className="text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:underline"
            >
              {t('nav.accounts')}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {departmentStats.map(({ dept, total, open, resolved }) => (
              <div
                key={dept.id}
                className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                  {getLocalizedName(dept, lang)}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE] shrink-0">
                  {open}/{total} ({resolved}✓)
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('dashboard.cityBreakdown')}
            </h3>
            <Link
              to="/admin/settings"
              className="text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:underline"
            >
              {t('nav.settings')}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {cityStats.map(({ city, total, open }) => (
              <button
                key={city.id}
                type="button"
                onClick={() => setActiveCityId(city.id)}
                className={`text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer ${
                  activeCityId === city.id
                    ? 'border-[#286D67] bg-[#DCEFE4]/60 dark:border-[#65CFC6] dark:bg-[#19382E]'
                    : 'border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] hover:border-[#CFC2A8]'
                }`}
              >
                <span className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                  {getLocalizedName(city, lang)}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE] shrink-0">
                  {open} open / {total}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <IssueDetailDrawer issue={activeDrawerIssue} onClose={() => setSelectedIssue(null)} />
    </div>
  );
}
