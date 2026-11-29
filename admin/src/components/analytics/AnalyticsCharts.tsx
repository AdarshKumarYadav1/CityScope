import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getDaysPending, getLocalizedName } from '../../lib/format';
import { EmptyState } from '../ui/States';
import type { CategoryRow, EnrichedIssue, IssueStatus, LanguageCode } from '../../types/database';

const STATUS_BAR_COLORS: Record<IssueStatus, string> = {
  reported: 'bg-[#CFC2A8] dark:bg-[#52615D]',
  verified: 'bg-[#A9B6E8]',
  assigned: 'bg-[#7952A6]',
  in_progress: 'bg-[#F1D995]',
  resolved: 'bg-[#286D67] dark:bg-[#65CFC6]',
  rejected: 'bg-[#E88D75]',
};

const ALL_STATUSES: IssueStatus[] = [
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

interface AnalyticsChartsProps {
  issues: EnrichedIssue[];
  categories: CategoryRow[];
  compact?: boolean;
}

export function AnalyticsCharts({ issues, categories, compact = false }: AnalyticsChartsProps) {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';

  const byCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      counts.set(issue.category_id, (counts.get(issue.category_id) ?? 0) + 1);
    }
    return categories
      .map((cat) => ({
        id: cat.id,
        name: getLocalizedName(cat, lang),
        count: counts.get(cat.id) ?? 0,
      }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, compact ? 6 : 13);
  }, [issues, categories, lang, compact]);

  const byLocality = useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      const key = issue.locality?.trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, compact ? 6 : 10);
  }, [issues, compact]);

  const statusCounts = useMemo(() => {
    const map: Record<IssueStatus, number> = {
      reported: 0,
      verified: 0,
      assigned: 0,
      in_progress: 0,
      resolved: 0,
      rejected: 0,
    };
    for (const issue of issues) {
      map[issue.status] = (map[issue.status] ?? 0) + 1;
    }
    return map;
  }, [issues]);

  const resolutionStats = useMemo(() => {
    const resolved = issues.filter((i) => i.status === 'resolved');
    const openCount = issues.filter(
      (i) => i.status !== 'resolved' && i.status !== 'rejected'
    ).length;
    const rate = issues.length > 0 ? Math.round((resolved.length / issues.length) * 100) : 0;

    let avgDays: number | null = null;
    if (resolved.length > 0) {
      const totalDays = resolved.reduce(
        (sum, item) => sum + getDaysPending(item.created_at, item.resolved_at),
        0
      );
      avgDays = totalDays / resolved.length;
    }

    return { resolvedCount: resolved.length, openCount, rate, avgDays };
  }, [issues]);

  const submissionTrends = useMemo(() => {
    if (issues.length === 0) return [];
    const countsByDay = new Map<string, number>();
    for (const issue of issues) {
      const day = issue.created_at.slice(0, 10);
      countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1);
    }
    return Array.from(countsByDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([day, count]) => ({ day: day.slice(5), count }));
  }, [issues]);

  const maxCategoryCount = Math.max(1, ...byCategory.map((c) => c.count));
  const maxLocalityCount = Math.max(1, ...byLocality.map((l) => l.count));
  const maxTrendCount = Math.max(1, ...submissionTrends.map((d) => d.count));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Issues by Category */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('analytics.byCategory')}
        </h3>
        {byCategory.length === 0 ? (
          <EmptyState title={t('analytics.noCategoryData')} />
        ) : (
          <div className="mt-4 space-y-3">
            {byCategory.map((item) => (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-3">
                    {item.name}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
                  <div
                    style={{ width: `${Math.round((item.count / maxCategoryCount) * 100)}%` }}
                    className="h-full rounded-full bg-[#286D67] dark:bg-[#65CFC6] transition-all"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Issues by Locality */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('analytics.byLocality')}
        </h3>
        {byLocality.length === 0 ? (
          <EmptyState title={t('analytics.noLocalityData')} />
        ) : (
          <div className="mt-4 space-y-3">
            {byLocality.map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-3">
                    {item.name}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
                  <div
                    style={{ width: `${Math.round((item.count / maxLocalityCount) * 100)}%` }}
                    className="h-full rounded-full bg-[#7952A6] dark:bg-[#A9B6E8] transition-all"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Status Distribution */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('analytics.statusDistribution')}
        </h3>
        {issues.length === 0 ? (
          <EmptyState title={t('common.noData')} />
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex h-3 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
              {ALL_STATUSES.map((st) => {
                const count = statusCounts[st];
                if (count === 0) return null;
                const pct = (count / issues.length) * 100;
                return (
                  <div
                    key={st}
                    style={{ width: `${pct}%` }}
                    className={STATUS_BAR_COLORS[st]}
                    title={`${t(`status.${st}`)}: ${count}`}
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {ALL_STATUSES.map((st) => (
                <div
                  key={st}
                  className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 px-2.5 py-2 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 truncate">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${STATUS_BAR_COLORS[st]}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t(`status.${st}`)}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 ml-1">
                    {statusCounts[st]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Submission Trends & Resolution Stats */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('analytics.resolutionStats')}
          </h3>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('analytics.resolutionRate')}
              </div>
              <div className="font-mono-num mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-400">
                {resolutionStats.rate}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('analytics.openBacklog')}
              </div>
              <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {resolutionStats.openCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('analytics.avgResolutionTime')}
              </div>
              <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {resolutionStats.avgDays !== null
                  ? t('analytics.daysUnit', { days: resolutionStats.avgDays.toFixed(1) })
                  : '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('analytics.submissionTrends')}
          </h3>
          {submissionTrends.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {t('analytics.noTrendData')}
            </p>
          ) : (
            <div className="mt-3 flex items-end gap-1.5 h-24 pt-2">
              {submissionTrends.map((point) => {
                const hPct = Math.max(12, Math.round((point.count / maxTrendCount) * 100));
                return (
                  <div key={point.day} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <div className="w-full flex items-end justify-center h-16">
                      <div
                        style={{ height: `${hPct}%` }}
                        title={`${point.day}: ${point.count}`}
                        className="w-full max-w-[22px] rounded-t-md bg-[#286D67]/85 dark:bg-[#65CFC6]/85 hover:bg-[#286D67] dark:hover:bg-[#65CFC6] transition"
                      />
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 truncate w-full text-center">
                      {point.day}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Priority Distribution (Honest Phase 5 empty state when not compact) */}
      {!compact && (
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('analytics.priorityDistribution')}
            </h3>
            <span className="rounded-md border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('priority.pendingBackend')}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {t('analytics.priorityPendingNote')}
          </p>
        </div>
      )}
    </div>
  );
}
