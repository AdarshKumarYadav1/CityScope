import { useTranslation } from 'react-i18next';
import { Eye, FileWarning, Search } from 'lucide-react';
import {
  formatRelativePending,
  getDaysPending,
  getLocalizedName,
} from '../../lib/format';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../ui/Badges';
import { EmptyState, TableSkeleton } from '../ui/States';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../../types/database';

export type TriageSortKey =
  | 'priority_desc'
  | 'created_desc'
  | 'reports_desc'
  | 'affected_desc'
  | 'severity_desc'
  | 'oldest_first';

interface OperationalTriageQueueProps {
  loading: boolean;
  paginatedQueue: EnrichedIssue[];
  totalFilteredCount: number;
  pageSize: number;
  safePage: number;
  totalPages: number;
  localSearch: string;
  categoryFilter: string;
  statusFilter: string;
  priorityFilter: 'all' | PriorityLevel;
  sortBy: TriageSortKey;
  categories: CategoryRow[];
  categoriesById: Record<string, CategoryRow>;
  departmentsById: Record<string, DepartmentRow>;
  lang: LanguageCode;
  onSearchChange: (val: string) => void;
  onCategoryFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onPriorityFilterChange: (val: 'all' | PriorityLevel) => void;
  onSortByChange: (val: TriageSortKey) => void;
  onPageChange: (nextPage: number) => void;
  onSelectIssue: (issue: EnrichedIssue) => void;
}

/**
 * Redesigned warm-cream Operational Triage Queue preserving every table column,
 * filter, sort order, pagination control, and Inspect action.
 */
export function OperationalTriageQueue({
  loading,
  paginatedQueue,
  totalFilteredCount,
  pageSize,
  safePage,
  totalPages,
  localSearch,
  categoryFilter,
  statusFilter,
  priorityFilter,
  sortBy,
  categories,
  categoriesById,
  departmentsById,
  lang,
  onSearchChange,
  onCategoryFilterChange,
  onStatusFilterChange,
  onPriorityFilterChange,
  onSortByChange,
  onPageChange,
  onSelectIssue,
}: OperationalTriageQueueProps) {
  const { t } = useTranslation();

  return (
    <section className="cs-overview-enter rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl shadow-[0_1px_3px_rgba(48,61,58,0.04)] overflow-hidden">
      <div className="p-5 border-b border-[#EFE7D6] dark:border-[#2C3834] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div>
          <h3 className="font-display text-base font-bold text-[#303D3A] dark:text-[#F4EFE3]">
            {t('dashboard.priorityQueue.title')}
          </h3>
          <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
            {t('dashboard.priorityQueue.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E7D78]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('common.search')}
              aria-label={t('common.search')}
              className="h-8 w-44 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/75 dark:bg-[#242E2B] pl-8 pr-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] focus:bg-[#FFFDF8] dark:focus:bg-[#1B2321] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label={t('common.allCategories')}
            className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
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
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label={t('common.allStatuses')}
            className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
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
            onChange={(e) => onPriorityFilterChange(e.target.value as 'all' | PriorityLevel)}
            aria-label={t('common.allPriorities')}
            className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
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
            onChange={(e) => onSortByChange(e.target.value as TriageSortKey)}
            aria-label={t('dashboard.priorityQueue.sortBy')}
            className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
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
                <tr className="border-b border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/75 dark:bg-[#242E2B]/80 text-[11px] font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
                  <th scope="col" className="py-3 px-4">{t('dashboard.priorityQueue.columns.issue')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.category')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.locality')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.priority')}</th>
                  <th scope="col" className="py-3 px-3 text-right">{t('dashboard.priorityQueue.columns.reports')}</th>
                  <th scope="col" className="py-3 px-3 text-right">{t('dashboard.priorityQueue.columns.affected')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.severity')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.pending')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.status')}</th>
                  <th scope="col" className="py-3 px-3">{t('dashboard.priorityQueue.columns.department')}</th>
                  <th scope="col" className="py-3 px-4 text-right">{t('dashboard.priorityQueue.columns.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7D6] dark:divide-[#26312E] text-xs">
                {paginatedQueue.map((issue) => {
                  const cat = categoriesById[issue.category_id];
                  const dept = issue.department_id ? departmentsById[issue.department_id] : null;
                  return (
                    <tr
                      key={issue.id}
                      onClick={() => onSelectIssue(issue)}
                      className="hover:bg-[#F7F2E6]/70 dark:hover:bg-[#242E2B]/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 max-w-[240px]">
                        <div className="font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                          {issue.title}
                        </div>
                        <div className="font-mono-num text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                          #{issue.id.slice(0, 8)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#3D4B47] dark:text-[#DCE3DE] whitespace-nowrap">
                        {getLocalizedName(cat, lang)}
                      </td>
                      <td className="py-3 px-3 text-[#52615D] dark:text-[#97A6A0] max-w-[140px] truncate">
                        {issue.locality || issue.location_name || t('common.unspecified')}
                      </td>
                      <td className="py-3 px-3">
                        <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {issue.report_count}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-[#3D4B47] dark:text-[#DCE3DE]">
                        {issue.total_people_affected}
                      </td>
                      <td className="py-3 px-3">
                        <SeverityMeter value={issue.effective_severity} />
                      </td>
                      <td className="py-3 px-3 font-mono-num text-[#52615D] dark:text-[#97A6A0] whitespace-nowrap">
                        {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                        <span className="sr-only">
                          {getDaysPending(issue.created_at, issue.resolved_at)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="py-3 px-3 text-[#52615D] dark:text-[#97A6A0] max-w-[150px] truncate">
                        {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectIssue(issue);
                          }}
                          className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 py-1 text-[11px] font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] cursor-pointer"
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE7D6] dark:border-[#2C3834] px-5 py-3 text-xs text-[#52615D] dark:text-[#97A6A0]">
            <span>
              {t('common.showingRange', {
                start: (safePage - 1) * pageSize + 1,
                end: Math.min(safePage * pageSize, totalFilteredCount),
                total: totalFilteredCount,
              })}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
                className="cs-comic-btn-sm rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-3 py-1 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6]/70 dark:hover:bg-[#2E3A36] disabled:opacity-45 cursor-pointer disabled:cursor-default"
              >
                {t('common.previous')}
              </button>
              <span className="font-mono-num px-2">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
                className="cs-comic-btn-sm rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-3 py-1 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6]/70 dark:hover:bg-[#2E3A36] disabled:opacity-45 cursor-pointer disabled:cursor-default"
              >
                {t('common.next')}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
