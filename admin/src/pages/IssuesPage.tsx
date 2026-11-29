import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, FileWarning, FilterX, Search } from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatDateShort, formatRelativePending, getLocalizedName } from '../lib/format';
import { compareByPriorityQueue } from '../lib/priority';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../components/ui/Badges';
import { EmptyState, ErrorBanner, TableSkeleton } from '../components/ui/States';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../types/database';

type DateRangeKey = 'all' | '7d' | '30d' | '90d';
type SortKey =
  | 'priority_desc'
  | 'created_desc'
  | 'reports_desc'
  | 'affected_desc'
  | 'severity_desc'
  | 'oldest_first';

const PAGE_SIZE = 12;

export function IssuesPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    categories,
    departments,
    issues,
    activeCityId,
    globalSearch,
    loading,
    error,
    refreshAll,
  } = useCityScopeData();

  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(
    () => searchParams.get('category') || 'all'
  );
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get('status') || 'all'
  );
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [localityFilter, setLocalityFilter] = useState(
    () => searchParams.get('locality') || 'all'
  );
  const [dateRange, setDateRange] = useState<DateRangeKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('priority_desc');
  const [page, setPage] = useState(1);
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);
  const [mountTimeMs] = useState(() => Date.now());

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

  const cityScopedIssues = useMemo(() => {
    if (activeCityId === 'all') return issues;
    return issues.filter((i) => i.city_id === activeCityId);
  }, [issues, activeCityId]);

  const localities = useMemo(() => {
    const set = new Set<string>();
    for (const i of cityScopedIssues) {
      if (i.locality?.trim()) set.add(i.locality.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cityScopedIssues]);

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

    const list = cityScopedIssues.filter((issue) => {
      if (categoryFilter !== 'all' && issue.category_id !== categoryFilter) return false;
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && issue.priority_level !== priorityFilter) return false;
      if (localityFilter !== 'all' && (issue.locality?.trim() ?? '') !== localityFilter) {
        return false;
      }
      if (cutoffMs !== null && new Date(issue.created_at).getTime() < cutoffMs) return false;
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
      if (sortBy === 'priority_desc') return compareByPriorityQueue(a, b);
      if (sortBy === 'reports_desc') return b.report_count - a.report_count;
      if (sortBy === 'affected_desc') return b.total_people_affected - a.total_people_affected;
      if (sortBy === 'severity_desc') return b.effective_severity - a.effective_severity;
      if (sortBy === 'oldest_first') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return sorted;
  }, [
    cityScopedIssues,
    search,
    globalSearch,
    categoryFilter,
    statusFilter,
    priorityFilter,
    localityFilter,
    dateRange,
    sortBy,
    categoriesById,
    lang,
    mountTimeMs,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedIssues = filteredIssues.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilters =
    search !== '' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    localityFilter !== 'all' ||
    dateRange !== 'all';

  function resetFilters() {
    setSearch('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setLocalityFilter('all');
    setDateRange('all');
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  }

  const activeDrawerIssue = useMemo(
    () => (selectedIssue ? issues.find((i) => i.id === selectedIssue.id) ?? selectedIssue : null),
    [issues, selectedIssue]
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {t('issues.title')}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{t('issues.subtitle')}</p>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t('topbar.searchPlaceholder')}
            aria-label={t('common.search')}
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs focus:border-[#286D67] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          aria-label={t('common.allCategories')}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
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
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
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
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
        >
          <option value="all">{t('common.allPriorities')}</option>
          {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {t(`priority.${lvl}`)}
            </option>
          ))}
        </select>

        <select
          value={localityFilter}
          onChange={(e) => {
            setLocalityFilter(e.target.value);
            setPage(1);
          }}
          aria-label={t('common.allLocalities')}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
        >
          <option value="all">{t('common.allLocalities')}</option>
          {localities.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          value={dateRange}
          onChange={(e) => {
            setDateRange(e.target.value as DateRangeKey);
            setPage(1);
          }}
          aria-label={t('issues.allDates')}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
        >
          <option value="all">{t('issues.allDates')}</option>
          <option value="7d">{t('issues.last7Days')}</option>
          <option value="30d">{t('issues.last30Days')}</option>
          <option value="90d">{t('issues.last90Days')}</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          aria-label={t('dashboard.priorityQueue.sortBy')}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
        >
          <option value="priority_desc">{t('dashboard.priorityQueue.sortOptions.priorityDesc')}</option>
          <option value="created_desc">{t('dashboard.priorityQueue.sortOptions.createdDesc')}</option>
          <option value="reports_desc">{t('dashboard.priorityQueue.sortOptions.reportsDesc')}</option>
          <option value="affected_desc">{t('dashboard.priorityQueue.sortOptions.affectedDesc')}</option>
          <option value="severity_desc">{t('dashboard.priorityQueue.sortOptions.severityDesc')}</option>
          <option value="oldest_first">{t('dashboard.priorityQueue.sortOptions.oldestFirst')}</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="cs-comic-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('common.clearFilters')}</span>
          </button>
        )}
      </div>

      {/* Full-width Issue Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <TableSkeleton rows={8} />
        ) : paginatedIssues.length === 0 ? (
          <EmptyState
            title={t('dashboard.priorityQueue.emptyTitle')}
            description={t('dashboard.priorityQueue.emptyBody')}
            icon={<FileWarning className="h-5 w-5" />}
            action={
              hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="cs-comic-btn rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {t('common.clearFilters')}
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th scope="col" className="py-2.5 px-4">{t('dashboard.priorityQueue.columns.issue')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.category')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.locality')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.priority')}</th>
                    <th scope="col" className="py-2.5 px-3 text-right">{t('dashboard.priorityQueue.columns.reports')}</th>
                    <th scope="col" className="py-2.5 px-3 text-right">{t('dashboard.priorityQueue.columns.affected')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.severity')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('issues.detail.reportedAt')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.pending')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.status')}</th>
                    <th scope="col" className="py-2.5 px-3">{t('dashboard.priorityQueue.columns.department')}</th>
                    <th scope="col" className="py-2.5 px-4 text-right">{t('dashboard.priorityQueue.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {paginatedIssues.map((issue) => {
                    const cat = categoriesById[issue.category_id];
                    const dept = issue.department_id ? departmentsById[issue.department_id] : null;
                    return (
                      <tr
                        key={issue.id}
                        onClick={() => setSelectedIssue(issue)}
                        className="hover:bg-slate-50/80 transition cursor-pointer"
                      >
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="font-medium text-slate-900 truncate">{issue.title}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            #{issue.id.slice(0, 8)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                          {getLocalizedName(cat, lang)}
                        </td>
                        <td className="py-3 px-3 text-slate-600 max-w-[140px] truncate">
                          {issue.locality || issue.location_name || t('common.unspecified')}
                        </td>
                        <td className="py-3 px-3">
                          <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900">
                          {issue.report_count}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-slate-700">
                          {issue.total_people_affected}
                        </td>
                        <td className="py-3 px-3">
                          <SeverityMeter value={issue.effective_severity} />
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {formatDateShort(issue.created_at, lang)}
                        </td>
                        <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                          {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="py-3 px-3 text-slate-600 max-w-[150px] truncate">
                          {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIssue(issue);
                            }}
                            className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
              <span>
                {t('common.showingRange', {
                  start: (safePage - 1) * PAGE_SIZE + 1,
                  end: Math.min(safePage * PAGE_SIZE, filteredIssues.length),
                  total: filteredIssues.length,
                })}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="cs-comic-btn-sm rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer disabled:cursor-default"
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
                  className="cs-comic-btn-sm rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer disabled:cursor-default"
                >
                  {t('common.next')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <IssueDetailDrawer issue={activeDrawerIssue} onClose={() => setSelectedIssue(null)} />
    </div>
  );
}
