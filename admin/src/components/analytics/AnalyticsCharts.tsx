import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getDaysPending, getLocalizedName } from '../../lib/format';
import { EmptyState } from '../ui/States';
import { PriorityBadge } from '../ui/Badges';
import type {
  CategoryRow,
  CityRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../../types/database';

const STATUS_BAR_COLORS: Record<IssueStatus, string> = {
  reported: 'bg-[#CFC2A8] dark:bg-[#52615D]',
  verified: 'bg-[#A9B6E8]',
  assigned: 'bg-[#7952A6]',
  in_progress: 'bg-[#F1D995]',
  resolved: 'bg-[#286D67] dark:bg-[#65CFC6]',
  rejected: 'bg-[#E88D75]',
};

const PRIORITY_COLORS: Record<PriorityLevel, { bar: string; chip: string }> = {
  critical: {
    bar: 'bg-[#D95D48]',
    chip: 'bg-[#FBE4DF] text-[#963626] border-[#E88D75] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]',
  },
  high: {
    bar: 'bg-[#D97724]',
    chip: 'bg-[#FCE9D8] text-[#9A4B16] border-[#E8A975] dark:bg-[#3E2716] dark:text-[#F3B583] dark:border-[#854D22]',
  },
  medium: {
    bar: 'bg-[#D4A73C]',
    chip: 'bg-[#FAF0CE] text-[#7A5714] border-[#F1D995] dark:bg-[#3A2F16] dark:text-[#F1D995] dark:border-[#6E5824]',
  },
  low: {
    bar: 'bg-[#286D67] dark:bg-[#65CFC6]',
    chip: 'bg-[#DCEFE4] text-[#1D5C48] border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]',
  },
};

const ALL_STATUSES: IssueStatus[] = [
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

const PRIORITY_ORDER: PriorityLevel[] = ['critical', 'high', 'medium', 'low'];

interface AnalyticsChartsProps {
  issues: EnrichedIssue[];
  categories: CategoryRow[];
  departments?: DepartmentRow[];
  cities?: CityRow[];
  allIssues?: EnrichedIssue[];
  priorityBackendReady?: boolean;
  compact?: boolean;
}

export function AnalyticsCharts({
  issues,
  categories,
  departments = [],
  cities = [],
  allIssues,
  priorityBackendReady = false,
  compact = false,
}: AnalyticsChartsProps) {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';

  const hasPriorityScores = useMemo(
    () => priorityBackendReady || issues.some((i) => i.priority_level !== null),
    [priorityBackendReady, issues]
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, { count: number; supporters: number; scoreSum: number; scoreCount: number }>();
    for (const issue of issues) {
      const cur = map.get(issue.category_id) ?? { count: 0, supporters: 0, scoreSum: 0, scoreCount: 0 };
      cur.count += 1;
      cur.supporters += issue.supporter_count;
      if (typeof issue.priority_score === 'number') {
        cur.scoreSum += issue.priority_score;
        cur.scoreCount += 1;
      }
      map.set(issue.category_id, cur);
    }
    return categories
      .map((cat) => {
        const entry = map.get(cat.id);
        return {
          id: cat.id,
          name: getLocalizedName(cat, lang),
          count: entry?.count ?? 0,
          supporters: entry?.supporters ?? 0,
          avgPriority: entry && entry.scoreCount > 0 ? entry.scoreSum / entry.scoreCount : null,
        };
      })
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

  const prioritySummary = useMemo(() => {
    const counts: Record<PriorityLevel, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    let overdue = 0;
    for (const issue of issues) {
      if (issue.priority_level) counts[issue.priority_level] += 1;
      if (issue.is_overdue) overdue += 1;
    }
    return { counts, overdue, totalScored: Object.values(counts).reduce((a, b) => a + b, 0) };
  }, [issues]);

  const byDepartmentPriority = useMemo(() => {
    if (!hasPriorityScores || departments.length === 0) return [];
    return departments
      .map((dept) => {
        const deptIssues = issues.filter((i) => i.department_id === dept.id);
        const criticalHigh = deptIssues.filter(
          (i) => i.priority_level === 'critical' || i.priority_level === 'high'
        ).length;
        const avgScore =
          deptIssues.length > 0
            ? deptIssues.reduce((sum, i) => sum + (i.priority_score ?? 0), 0) / deptIssues.length
            : 0;
        return { dept, total: deptIssues.length, criticalHigh, avgScore };
      })
      .filter((row) => row.total > 0)
      .sort((a, b) => b.avgScore - a.avgScore);
  }, [hasPriorityScores, departments, issues]);

  const byCityPriority = useMemo(() => {
    const source = allIssues ?? issues;
    if (!hasPriorityScores || cities.length === 0) return [];
    return cities
      .filter((c) => c.is_active)
      .map((city) => {
        const cIssues = source.filter((i) => i.city_id === city.id);
        const criticalHigh = cIssues.filter(
          (i) => i.priority_level === 'critical' || i.priority_level === 'high'
        ).length;
        const avgScore =
          cIssues.length > 0
            ? cIssues.reduce((sum, i) => sum + (i.priority_score ?? 0), 0) / cIssues.length
            : 0;
        return { city, total: cIssues.length, criticalHigh, avgScore };
      })
      .filter((row) => row.total > 0);
  }, [hasPriorityScores, cities, allIssues, issues]);

  const communitySupportStats = useMemo(() => {
    const totalSupporters = issues.reduce((s, i) => s + i.supporter_count, 0);
    const totalAffected = issues.reduce((s, i) => s + i.total_people_affected, 0);
    const avgSupporters = issues.length > 0 ? totalSupporters / issues.length : 0;
    const topSupported = [...issues]
      .sort((a, b) => b.supporter_count - a.supporter_count)
      .slice(0, 5);
    return { totalSupporters, totalAffected, avgSupporters, topSupported };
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

  const departmentPerformance = useMemo(() => {
    if (departments.length === 0) return [];
    return departments
      .map((dept) => {
        const deptIssues = issues.filter((i) => i.department_id === dept.id);
        const resolved = deptIssues.filter((i) => i.status === 'resolved');
        const open = deptIssues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected');
        const overdue = open.filter((i) => i.is_overdue).length;
        const rate = deptIssues.length > 0 ? Math.round((resolved.length / deptIssues.length) * 100) : 0;
        const avgDays =
          resolved.length > 0
            ? resolved.reduce(
                (sum, item) => sum + getDaysPending(item.created_at, item.resolved_at),
                0
              ) / resolved.length
            : null;
        return {
          dept,
          total: deptIssues.length,
          openCount: open.length,
          resolvedCount: resolved.length,
          rate,
          overdue,
          avgDays,
        };
      })
      .sort((a, b) => b.total - a.total || b.rate - a.rate);
  }, [departments, issues]);

  const submissionTrends = useMemo(() => {
    if (issues.length === 0) return [];
    const byDay = new Map<string, { count: number; scoreSum: number; scoreCnt: number }>();
    for (const issue of issues) {
      const day = issue.created_at.slice(0, 10);
      const cur = byDay.get(day) ?? { count: 0, scoreSum: 0, scoreCnt: 0 };
      cur.count += 1;
      if (typeof issue.priority_score === 'number') {
        cur.scoreSum += issue.priority_score;
        cur.scoreCnt += 1;
      }
      byDay.set(day, cur);
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([day, val]) => ({
        day: day.slice(5),
        count: val.count,
        avgScore: val.scoreCnt > 0 ? val.scoreSum / val.scoreCnt : null,
      }));
  }, [issues]);

  const maxCategoryCount = Math.max(1, ...byCategory.map((c) => c.count));
  const maxLocalityCount = Math.max(1, ...byLocality.map((l) => l.count));
  const maxTrendCount = Math.max(1, ...submissionTrends.map((d) => d.count));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Issues by Category (with avg priority + supporters when available) */}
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
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                    {item.name}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                    {item.count}
                    {item.avgPriority !== null && (
                      <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                        · P{Math.round(item.avgPriority)} · {item.supporters}↑
                      </span>
                    )}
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
                        title={`${point.day}: ${point.count}${point.avgScore !== null ? ` (avg P${Math.round(point.avgScore)})` : ''}`}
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

      {/* Priority Distribution & Analytics */}
      {!compact && (
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('analytics.priorityDistribution')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('analytics.prioritySubtitle')}
              </p>
            </div>
            {!hasPriorityScores && (
              <span className="rounded-md border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('priority.pendingBackend')}
              </span>
            )}
          </div>

          {!hasPriorityScores ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('analytics.priorityPendingNote')}
            </p>
          ) : (
            <div className="space-y-5">
              {/* Distribution Stacked Bar & 5 KPI Tiles */}
              {prioritySummary.totalScored > 0 && (
                <div className="flex h-3 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  {PRIORITY_ORDER.map((lvl) => {
                    const cnt = prioritySummary.counts[lvl];
                    if (cnt === 0) return null;
                    return (
                      <div
                        key={lvl}
                        style={{ width: `${(cnt / prioritySummary.totalScored) * 100}%` }}
                        className={PRIORITY_COLORS[lvl].bar}
                        title={`${t(`priority.${lvl}`)}: ${cnt}`}
                      />
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {PRIORITY_ORDER.map((lvl) => (
                  <div
                    key={lvl}
                    className={`rounded-xl border px-3 py-2.5 text-xs ${PRIORITY_COLORS[lvl].chip}`}
                  >
                    <div className="font-semibold">{t(`priority.${lvl}`)}</div>
                    <div className="font-mono-num text-xl font-bold mt-1">
                      {prioritySummary.counts[lvl]}
                    </div>
                  </div>
                ))}
                <div className="rounded-xl border border-[#E88D75] bg-[#FBE4DF]/70 text-[#963626] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537] px-3 py-2.5 text-xs">
                  <div className="font-semibold">{t('authority.kpiOverdue')}</div>
                  <div className="font-mono-num text-xl font-bold mt-1">
                    {prioritySummary.overdue}
                  </div>
                </div>
              </div>

              {/* Department Priority + City Priority + Priority Trends */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    {t('analytics.priorityByDepartment')}
                  </h4>
                  {byDepartmentPriority.length === 0 ? (
                    <p className="text-xs text-slate-500">{t('common.noData')}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {byDepartmentPriority.map((row) => (
                        <div key={row.dept.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                              {getLocalizedName(row.dept, lang)}
                            </span>
                            <span className="font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                              {t('analytics.avgScoreLabel', { score: Math.round(row.avgScore) })} ·{' '}
                              {row.criticalHigh}/{row.total} {t('analytics.highCriticalShort')}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, Math.round(row.avgScore))}%` }}
                              className="h-full rounded-full bg-[#7952A6]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    {t('analytics.priorityByCity')}
                  </h4>
                  {byCityPriority.length === 0 ? (
                    <p className="text-xs text-slate-500">{t('common.noData')}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {byCityPriority.map((row) => (
                        <div key={row.city.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                              {getLocalizedName(row.city, lang)}
                            </span>
                            <span className="font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                              {t('analytics.avgScoreLabel', { score: Math.round(row.avgScore) })} ·{' '}
                              {row.criticalHigh}/{row.total} {t('analytics.highCriticalShort')}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, Math.round(row.avgScore))}%` }}
                              className="h-full rounded-full bg-[#286D67] dark:bg-[#65CFC6]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Priority Score Trends Over Time & Community Support Analytics */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    {t('analytics.priorityTrends')}
                  </h4>
                  {submissionTrends.length === 0 ? (
                    <p className="text-xs text-slate-500">{t('analytics.noTrendData')}</p>
                  ) : (
                    <div className="flex items-end gap-1.5 h-24 pt-2">
                      {submissionTrends.map((point) => {
                        const avg = point.avgScore ?? 0;
                        const hPct = Math.max(10, Math.round(avg));
                        return (
                          <div key={point.day} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                            <div className="w-full flex items-end justify-center h-16">
                              <div
                                style={{ height: `${hPct}%` }}
                                title={`${point.day}: ${Math.round(avg)}/100`}
                                className="w-full max-w-[22px] rounded-t-md bg-[#7952A6]/85 hover:bg-[#7952A6] transition"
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

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    {t('analytics.communitySupportTitle')}
                  </h4>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-2.5 text-xs">
                      <div className="text-[11px] text-slate-500">{t('analytics.totalSupporters')}</div>
                      <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                        {communitySupportStats.totalSupporters}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-2.5 text-xs">
                      <div className="text-[11px] text-slate-500">{t('analytics.avgSupporters')}</div>
                      <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                        {communitySupportStats.avgSupporters.toFixed(1)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-2.5 text-xs">
                      <div className="text-[11px] text-slate-500">{t('analytics.totalAffected')}</div>
                      <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                        {communitySupportStats.totalAffected}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {communitySupportStats.topSupported.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 dark:border-slate-800 px-2.5 py-1.5"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {item.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <PriorityBadge level={item.priority_level} score={item.priority_score} />
                          <span className="font-mono-num font-bold text-[#286D67] dark:text-[#65CFC6]">
                            {item.supporter_count}↑
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Department Performance & Resolution Breakdown */}
      {!compact && departmentPerformance.length > 0 && (
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('analytics.departmentPerformance')}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 pr-4">{t('analytics.deptColDepartment')}</th>
                  <th scope="col" className="py-2 px-3">{t('analytics.deptColTotal')}</th>
                  <th scope="col" className="py-2 px-3">{t('analytics.deptColOpen')}</th>
                  <th scope="col" className="py-2 px-3">{t('analytics.deptColResolved')}</th>
                  <th scope="col" className="py-2 px-3">{t('analytics.deptColRate')}</th>
                  <th scope="col" className="py-2 px-3">{t('analytics.deptColOverdue')}</th>
                  <th scope="col" className="py-2 pl-3 text-right">{t('analytics.deptColAvgDays')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {departmentPerformance.map((row) => (
                  <tr key={row.dept.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {getLocalizedName(row.dept, lang)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">{row.total}</td>
                    <td className="py-2.5 px-3 font-mono-num">{row.openCount}</td>
                    <td className="py-2.5 px-3 font-mono-num text-emerald-700 dark:text-emerald-400">
                      {row.resolvedCount}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-semibold">{row.rate}%</td>
                    <td className="py-2.5 px-3 font-mono-num text-rose-700 dark:text-rose-400">
                      {row.overdue}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono-num">
                      {row.avgDays !== null
                        ? t('analytics.daysUnit', { days: row.avgDays.toFixed(1) })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
