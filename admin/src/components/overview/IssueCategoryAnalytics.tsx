import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3 } from 'lucide-react';
import { getLocalizedName } from '../../lib/format';
import { EmptyState } from '../ui/States';
import type { CategoryRow, EnrichedIssue, LanguageCode } from '../../types/database';

const CATEGORY_COLORS = [
  { fill: 'from-[#286D67]/85 to-[#65CFC6]/20', bar: 'bg-[#286D67] dark:bg-[#65CFC6]', dot: 'bg-[#286D67] dark:bg-[#65CFC6]' },
  { fill: 'from-[#7952A6]/80 to-[#A9B6E8]/20', bar: 'bg-[#7952A6] dark:bg-[#A9B6E8]', dot: 'bg-[#7952A6] dark:bg-[#A9B6E8]' },
  { fill: 'from-[#D4A73C]/85 to-[#F1D995]/20', bar: 'bg-[#D4A73C] dark:bg-[#F1D995]', dot: 'bg-[#D4A73C] dark:bg-[#F1D995]' },
  { fill: 'from-[#E88D75]/85 to-[#E9BDB4]/20', bar: 'bg-[#E88D75]', dot: 'bg-[#E88D75]' },
  { fill: 'from-[#5A8F76]/85 to-[#C9DECE]/25', bar: 'bg-[#5A8F76]', dot: 'bg-[#5A8F76]' },
  { fill: 'from-[#6478BD]/85 to-[#A9B6E8]/20', bar: 'bg-[#6478BD]', dot: 'bg-[#6478BD]' },
];

interface IssueCategoryAnalyticsProps {
  issues: EnrichedIssue[];
  categories: CategoryRow[];
  lang: LanguageCode;
  onSelectCategory?: (categoryId: string) => void;
}

/**
 * Light-surface analytical panel showing issue category volume as a vertical
 * pill bar composition paired with ranked category breakdown bars.
 */
export function IssueCategoryAnalytics({
  issues,
  categories,
  lang,
  onSelectCategory,
}: IssueCategoryAnalyticsProps) {
  const { t } = useTranslation();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const categoryStats = useMemo(() => {
    const counts = new Map<string, { count: number; supporters: number }>();
    for (const issue of issues) {
      const cur = counts.get(issue.category_id) ?? { count: 0, supporters: 0 };
      cur.count += 1;
      cur.supporters += issue.supporter_count;
      counts.set(issue.category_id, cur);
    }

    return categories
      .map((cat) => {
        const entry = counts.get(cat.id);
        return {
          id: cat.id,
          name: getLocalizedName(cat, lang),
          count: entry?.count ?? 0,
          supporters: entry?.supporters ?? 0,
        };
      })
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [issues, categories, lang]);

  const totalIssues = issues.length;
  const maxCount = Math.max(1, ...categoryStats.map((c) => c.count));
  const chartColumns = categoryStats.slice(0, 6);

  return (
    <section
      aria-label={t('dashboard.categoryAnalytics.title')}
      className="cs-overview-enter rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(48,61,58,0.04)] flex flex-col justify-between gap-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#303D3A] dark:text-[#F4EFE3]">
            {t('dashboard.categoryAnalytics.title')}
          </h3>
          <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
            {t('dashboard.categoryAnalytics.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6] dark:bg-[#242E2B] px-2.5 py-1 text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE]">
            <BarChart3 className="h-3 w-3 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
            {t('dashboard.categoryAnalytics.issuesCount', { count: totalIssues })}
          </span>
        </div>
      </div>

      {categoryStats.length === 0 ? (
        <EmptyState title={t('dashboard.categoryAnalytics.noData')} />
      ) : (
        <>
          {/* Dribbble Reference B style elevated vertical bar columns */}
          <div className="rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/65 dark:bg-[#141A18]/60 px-4 pt-5 pb-3">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 items-end h-36">
              {chartColumns.map((row, idx) => {
                const heightPct = Math.max(18, Math.round((row.count / maxCount) * 100));
                const palette = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
                const isHovered = hoveredId === row.id;
                const dimmed = hoveredId !== null && !isHovered;

                return (
                  <button
                    key={row.id}
                    type="button"
                    onMouseEnter={() => setHoveredId(row.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectCategory?.(row.id)}
                    className={`group flex flex-col items-center justify-end h-full gap-1.5 cursor-pointer transition-opacity duration-200 ${
                      dimmed ? 'opacity-50' : 'opacity-100'
                    }`}
                    title={`${row.name}: ${row.count}`}
                  >
                    <span className="font-mono-num text-[11px] font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                      {row.count}
                    </span>
                    <div className="w-full max-w-[44px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-xl border-t-2 border-[#286D67] dark:border-[#65CFC6] bg-gradient-to-b ${palette.fill} transition-all duration-300 group-hover:brightness-105`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="w-full truncate text-center text-[10px] font-semibold text-[#52615D] dark:text-[#CBD4CE]">
                      {row.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ranked category distribution list */}
          <ul className="space-y-2.5">
            {categoryStats.slice(0, 6).map((row, idx) => {
              const palette = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
              const sharePct = totalIssues > 0 ? Math.round((row.count / totalIssues) * 100) : 0;
              return (
                <li key={row.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredId(row.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => onSelectCategory?.(row.id)}
                      className="inline-flex items-center gap-2 font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:text-[#286D67] dark:hover:text-[#65CFC6] truncate cursor-pointer text-left"
                    >
                      <span className={`h-2 w-2 rounded-full shrink-0 ${palette.dot}`} aria-hidden="true" />
                      <span className="truncate">{row.name}</span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0] hidden sm:inline">
                        {t('dashboard.categoryAnalytics.supportersCount', { count: row.supporters })}
                      </span>
                      <span className="font-mono-num font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {row.count}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#6E7D78] dark:text-[#97A6A0] w-8 text-right">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
                    <div
                      className={`cs-bar-grow-x h-full rounded-full ${palette.bar}`}
                      style={{ width: `${Math.max(4, (row.count / maxCount) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
