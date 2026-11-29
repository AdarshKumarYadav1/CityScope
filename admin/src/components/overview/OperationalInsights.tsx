import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronRight, ClockAlert, Flame, MapPin } from 'lucide-react';
import { getLocalizedName } from '../../lib/format';
import { compareByPriorityQueue } from '../../lib/priority';
import { PriorityBadge, StatusBadge } from '../ui/Badges';
import { EmptyState } from '../ui/States';
import type { CategoryRow, EnrichedIssue, LanguageCode } from '../../types/database';

interface OperationalInsightsProps {
  issues: EnrichedIssue[];
  categoriesById: Record<string, CategoryRow>;
  lang: LanguageCode;
  pendingCount: number;
  overdueCount: number | null;
  highSeverityOpenCount: number;
  onSelectIssue: (issue: EnrichedIssue) => void;
  onQuickFilterReported?: () => void;
  onQuickFilterLocality?: (locality: string) => void;
}

/**
 * Compact operational insights region summarizing top priority items,
 * overdue/pending watch counters, and critical locality clusters from live data.
 */
export function OperationalInsights({
  issues,
  categoriesById,
  lang,
  pendingCount,
  overdueCount,
  highSeverityOpenCount,
  onSelectIssue,
  onQuickFilterReported,
  onQuickFilterLocality,
}: OperationalInsightsProps) {
  const { t } = useTranslation();

  const topPriorityIssues = useMemo(() => {
    return issues
      .filter((i) => i.status !== 'resolved' && i.status !== 'rejected')
      .slice()
      .sort(compareByPriorityQueue)
      .slice(0, 3);
  }, [issues]);

  const localityHotspots = useMemo(() => {
    const byLocality = new Map<string, { locality: string; total: number; open: number; maxSeverity: number }>();
    for (const issue of issues) {
      const name = (issue.locality || issue.location_name || '').trim();
      if (!name) continue;
      const cur = byLocality.get(name) ?? { locality: name, total: 0, open: 0, maxSeverity: 0 };
      cur.total += 1;
      if (issue.status !== 'resolved' && issue.status !== 'rejected') {
        cur.open += 1;
        cur.maxSeverity = Math.max(cur.maxSeverity, issue.effective_severity);
      }
      byLocality.set(name, cur);
    }
    return Array.from(byLocality.values())
      .sort((a, b) => b.open - a.open || b.maxSeverity - a.maxSeverity || b.total - a.total)
      .slice(0, 4);
  }, [issues]);

  return (
    <section aria-label={t('dashboard.insights.title')} className="cs-overview-enter space-y-3">
      <div>
        <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
          {t('dashboard.insights.title')}
        </h3>
        <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
          {t('dashboard.insights.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Highest Priority Ranked Issues */}
        <div className="lg:col-span-5 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 shadow-[0_1px_3px_rgba(48,61,58,0.04)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#52615D] dark:text-[#CBD4CE] inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-[#D95D48]" aria-hidden="true" />
              {t('dashboard.insights.topPriorityTitle')}
            </h4>
            <span className="font-mono-num text-[11px] font-semibold text-[#6E7D78] dark:text-[#97A6A0]">
              {topPriorityIssues.length}
            </span>
          </div>

          {topPriorityIssues.length === 0 ? (
            <EmptyState title={t('dashboard.insights.topPriorityEmpty')} />
          ) : (
            <ul className="space-y-2">
              {topPriorityIssues.map((issue) => (
                <li key={issue.id}>
                  <button
                    type="button"
                    onClick={() => onSelectIssue(issue)}
                    className="w-full text-left rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/60 dark:bg-[#242E2B]/80 hover:border-[#CFC2A8] dark:hover:border-[#3E4D48] hover:bg-[#EFE7D6]/60 dark:hover:bg-[#242E2B] px-3.5 py-2.5 transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                        {issue.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                        <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                        <StatusBadge status={issue.status} />
                        <span className="truncate">
                          {getLocalizedName(categoriesById[issue.category_id], lang)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#6E7D78] shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Pending Verification & Overdue Watch */}
        <div className="lg:col-span-3 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 shadow-[0_1px_3px_rgba(48,61,58,0.04)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#52615D] dark:text-[#CBD4CE] inline-flex items-center gap-1.5">
              <ClockAlert className="h-3.5 w-3.5 text-[#D97724]" aria-hidden="true" />
              {t('dashboard.insights.attentionTitle')}
            </h4>
          </div>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            <button
              type="button"
              onClick={onQuickFilterReported}
              className="w-full rounded-2xl border border-[#F1D995]/85 bg-[#FAF0CE]/60 dark:bg-[#3A2F16]/80 dark:border-[#6E5824] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:brightness-97 transition cursor-pointer"
            >
              <span className="text-xs font-semibold text-[#7A5714] dark:text-[#F1D995]">
                {t('dashboard.insights.attentionPending')}
              </span>
              <span className="font-mono-num text-lg font-bold text-[#7A5714] dark:text-[#F1D995]">
                {pendingCount}
              </span>
            </button>

            <div className="rounded-2xl border border-[#E88D75]/65 bg-[#FBE4DF]/55 dark:bg-[#40211D]/80 dark:border-[#8C4537] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#963626] dark:text-[#F2A694]">
                {t('dashboard.insights.attentionOverdue')}
              </span>
              <span className="font-mono-num text-lg font-bold text-[#963626] dark:text-[#F2A694]">
                {overdueCount !== null ? overdueCount : '—'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/75 dark:bg-[#242E2B] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#D95D48]" aria-hidden="true" />
                {t('dashboard.insights.attentionHighSeverity')}
              </span>
              <span className="font-mono-num text-lg font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                {highSeverityOpenCount}
              </span>
            </div>
          </div>
        </div>

        {/* High-Density Localities / Clusters */}
        <div className="lg:col-span-4 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 shadow-[0_1px_3px_rgba(48,61,58,0.04)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#52615D] dark:text-[#CBD4CE] inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
              {t('dashboard.insights.hotspotsTitle')}
            </h4>
          </div>

          {localityHotspots.length === 0 ? (
            <EmptyState title={t('dashboard.insights.hotspotsEmpty')} />
          ) : (
            <ul className="space-y-2">
              {localityHotspots.map((loc) => (
                <li key={loc.locality}>
                  <button
                    type="button"
                    onClick={() => onQuickFilterLocality?.(loc.locality)}
                    className="w-full rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/65 dark:bg-[#242E2B]/80 hover:border-[#CFC2A8] dark:hover:border-[#3E4D48] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                      {loc.locality}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-[#286D67] dark:text-[#65CFC6] shrink-0">
                      {t('dashboard.insights.localityOpenCount', {
                        open: loc.open,
                        total: loc.total,
                      })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
