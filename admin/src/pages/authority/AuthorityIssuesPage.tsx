import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { List, Map as MapIcon, Search } from 'lucide-react';
import { useAuthorityData } from '../../context/AuthorityContext';
import { formatDateTime, formatRelativePending, getLocalizedName } from '../../lib/format';
import { compareByPriorityQueue } from '../../lib/priority';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../../components/ui/Badges';
import { EmptyState, TableSkeleton } from '../../components/ui/States';
import { LeafletIssueMap } from '../../components/map/LeafletIssueMap';
import type { EnrichedIssue, IssueStatus, LanguageCode, PriorityLevel } from '../../types/database';

type AuthoritySortKey = 'priority_desc' | 'oldest_first' | 'reports_desc' | 'updated_desc';
type AuthorityDateKey = 'all' | '7d' | '30d' | '90d';

export function AuthorityIssuesPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const navigate = useNavigate();
  const {
    issues,
    categories,
    departments,
    cities,
    tileUrl,
    tileAttribution,
    globalSearch,
    loading,
  } = useAuthorityData();

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [dateRange, setDateRange] = useState<AuthorityDateKey>('all');
  const [sortBy, setSortBy] = useState<AuthoritySortKey>('priority_desc');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [mountTimeMs] = useState(() => Date.now());

  const categoriesById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );
  const departmentsById = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d])),
    [departments]
  );

  const filteredIssues = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    const cutoffMs =
      dateRange === '7d'
        ? mountTimeMs - 7 * 86400000
        : dateRange === '30d'
          ? mountTimeMs - 30 * 86400000
          : dateRange === '90d'
            ? mountTimeMs - 90 * 86400000
            : null;

    const list = issues.filter((issue) => {
      if (priorityFilter !== 'all' && issue.priority_level !== priorityFilter) return false;
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && issue.category_id !== categoryFilter) return false;
      if (overdueOnly && !issue.isOverdue) return false;
      if (assignmentFilter === 'assigned' && !issue.assigned_to) return false;
      if (assignmentFilter === 'unassigned' && issue.assigned_to) return false;
      if (cutoffMs !== null && new Date(issue.created_at).getTime() < cutoffMs) return false;
      if (urgencyFilter !== 'all') {
        if (String(issue.orig_urgency) !== urgencyFilter) return false;
      }
      if (q) {
        const cat = categoriesById[issue.category_id];
        const hay = [
          issue.id,
          issue.title,
          issue.locality ?? '',
          issue.location_name ?? '',
          getLocalizedName(cat, lang),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'oldest_first') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === 'reports_desc') {
        return b.report_count - a.report_count || compareByPriorityQueue(a, b);
      }
      if (sortBy === 'updated_desc') {
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
      return compareByPriorityQueue(a, b);
    });
    return sorted;
  }, [
    issues,
    priorityFilter,
    statusFilter,
    categoryFilter,
    urgencyFilter,
    assignmentFilter,
    dateRange,
    overdueOnly,
    sortBy,
    search,
    globalSearch,
    categoriesById,
    lang,
    mountTimeMs,
  ]);

  const mapEnrichedIssues = useMemo<EnrichedIssue[]>(
    () =>
      filteredIssues.map((i) => ({
        ...i,
        created_by: '',
        priority_score: i.priority_score,
        priority_level: i.priority_level,
      })),
    [filteredIssues]
  );

  const activeCity = cities.find((c) => c.is_active) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-bold text-[#303D3A] dark:text-[#F4EFE3]">
            {t('authority.navIssues')}
          </h1>
          <p className="text-xs text-[#52615D] dark:text-[#CBD4CE]">
            {t('authority.privacyNotice')}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-0.5 text-xs w-fit">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer transition ${viewMode === 'list'
              ? 'bg-[#286D67] text-[#FFFDF8]'
              : 'text-[#52615D] dark:text-[#CBD4CE]'
              }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('authority.listView')}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer transition ${viewMode === 'map'
              ? 'bg-[#286D67] text-[#FFFDF8]'
              : 'text-[#52615D] dark:text-[#CBD4CE]'
              }`}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('authority.mapView')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E7D78]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('topbar.searchPlaceholder')}
            className="h-8 w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] pl-8 pr-3 text-xs text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:outline-none"
          />
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
          aria-label={t('common.allPriorities')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
        >
          <option value="all">{t('common.allPriorities')}</option>
          {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {t(`priority.${lvl}`)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={t('common.allStatuses')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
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
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label={t('common.allCategories')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
        >
          <option value="all">{t('common.allCategories')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {getLocalizedName(c, lang)}
            </option>
          ))}
        </select>

        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value)}
          aria-label={t('authority.filterUrgency')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
        >
          <option value="all">{t('authority.allUrgencies')}</option>
          <option value="3">{t('urgency.3')}</option>
          <option value="2">{t('urgency.2')}</option>
          <option value="1">{t('urgency.1')}</option>
        </select>

        <select
          value={assignmentFilter}
          onChange={(e) => setAssignmentFilter(e.target.value as 'all' | 'assigned' | 'unassigned')}
          aria-label={t('authority.filterAssignment')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
        >
          <option value="all">{t('authority.assignmentAll')}</option>
          <option value="assigned">{t('authority.assignmentAssignedToMe')}</option>
          <option value="unassigned">{t('authority.assignmentUnassigned')}</option>
        </select>

        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as AuthorityDateKey)}
          aria-label={t('issues.allDates')}
          className="h-8 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
        >
          <option value="all">{t('issues.allDates')}</option>
          <option value="7d">{t('issues.last7Days')}</option>
          <option value="30d">{t('issues.last30Days')}</option>
          <option value="90d">{t('issues.last90Days')}</option>
        </select>

        <div className="flex items-center justify-between gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as AuthoritySortKey)}
            aria-label={t('dashboard.priorityQueue.sortBy')}
            className="h-8 flex-1 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/60 dark:bg-[#242E2B] px-2 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
          >
            <option value="priority_desc">{t('dashboard.priorityQueue.sortOptions.priorityDesc')}</option>
            <option value="oldest_first">{t('dashboard.priorityQueue.sortOptions.oldestFirst')}</option>
            <option value="reports_desc">{t('dashboard.priorityQueue.sortOptions.reportsDesc')}</option>
            <option value="updated_desc">{t('authority.sortUpdatedDesc')}</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] whitespace-nowrap">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            <span>{t('authority.overdueBadge')}</span>
          </label>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : viewMode === 'map' ? (
        <div className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-4">
          <LeafletIssueMap
            issues={mapEnrichedIssues}
            categoriesById={categoriesById}
            activeCity={activeCity}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            onSelectIssue={(issue) => navigate(`/authority/issues/${issue.id}`)}
            heightClassName="h-[460px]"
          />
        </div>
      ) : filteredIssues.length === 0 ? (
        <EmptyState title={t('dashboard.priorityQueue.emptyTitle')} />
      ) : (
        <div className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] text-[11px] font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
                <th scope="col" className="py-3 px-4">{t('dashboard.priorityQueue.columns.issue')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.priority')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.category')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.department')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.reports')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.pending')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.severity')}</th>
                <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.status')}</th>
                <th scope="col" className="py-3 px-4 text-right">{t('dashboard.priorityQueue.columns.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7D6] dark:divide-[#26312E]">
              {filteredIssues.map((issue) => {
                const cat = categoriesById[issue.category_id];
                const dept = issue.department_id ? departmentsById[issue.department_id] : null;
                return (
                  <tr key={issue.id} className="hover:bg-[#F7F2E6]/50 dark:hover:bg-[#242E2B]/60">
                    <td className="py-3 px-4 max-w-[260px]">
                      <div className="font-bold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                        {issue.title}
                      </div>
                      <div className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                        {issue.locality || t('common.unspecified')} • {formatDateTime(issue.created_at, lang)}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                    </td>
                    <td className="py-3 px-3 text-[#52615D] dark:text-[#CBD4CE]">
                      {getLocalizedName(cat, lang)}
                    </td>
                    <td className="py-3 px-3 text-[#52615D] dark:text-[#CBD4CE]">
                      {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">
                      {issue.supporter_count} / {issue.total_people_affected}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-[#52615D] dark:text-[#CBD4CE]">
                      {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                    </td>
                    <td className="py-3 px-3">
                      <SeverityMeter value={issue.effective_severity} />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={issue.status} />
                        {issue.isOverdue && (
                          <span className="rounded-lg bg-[#FBE4DF] px-1.5 py-0.5 text-[10px] font-bold text-[#963626] border border-[#E88D75] dark:bg-[#40211D] dark:border-[#8C4537] dark:text-[#F2A694]">
                            {t('authority.overdueBadge')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/authority/issues/${issue.id}`}
                        className="cs-comic-btn-sm inline-flex items-center rounded-xl bg-[#286D67] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752]"
                      >
                        {t('common.viewDetails')}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
