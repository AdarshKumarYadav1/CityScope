import { useTranslation } from 'react-i18next';
import { ClockAlert } from 'lucide-react';
import type { PriorityLevel } from '../../types/database';

interface PriorityDistributionProps {
  critical: number;
  high: number;
  medium: number;
  low: number;
  overdue: number;
  activePriorityFilter: 'all' | PriorityLevel;
  onSelectPriority?: (level: 'all' | PriorityLevel) => void;
}

/**
 * Horizontal workload distribution strip across Phase 5 priority levels
 * plus overdue deadline count, grounded strictly in live issue counts.
 */
export function PriorityDistribution({
  critical,
  high,
  medium,
  low,
  overdue,
  activePriorityFilter,
  onSelectPriority,
}: PriorityDistributionProps) {
  const { t } = useTranslation();
  const totalPrioritized = critical + high + medium + low;

  const pct = (count: number) =>
    totalPrioritized > 0 ? Math.round((count / totalPrioritized) * 100) : 0;

  const tiers: Array<{
    key: PriorityLevel;
    label: string;
    count: number;
    dotClass: string;
    barClass: string;
    cardClass: string;
  }> = [
    {
      key: 'critical',
      label: t('priority.critical'),
      count: critical,
      dotClass: 'bg-[#D95D48]',
      barClass: 'bg-[#D95D48]',
      cardClass:
        'border-[#E88D75]/65 bg-[#FBE4DF]/55 text-[#963626] dark:bg-[#40211D]/80 dark:text-[#F2A694] dark:border-[#8C4537]',
    },
    {
      key: 'high',
      label: t('priority.high'),
      count: high,
      dotClass: 'bg-[#D97724]',
      barClass: 'bg-[#D97724]',
      cardClass:
        'border-[#E8A975]/70 bg-[#FCE9D8]/55 text-[#9A4B16] dark:bg-[#3E2716]/80 dark:text-[#F3B583] dark:border-[#854D22]',
    },
    {
      key: 'medium',
      label: t('priority.medium'),
      count: medium,
      dotClass: 'bg-[#D4A73C]',
      barClass: 'bg-[#D4A73C]',
      cardClass:
        'border-[#F1D995]/85 bg-[#FAF0CE]/60 text-[#7A5714] dark:bg-[#3A2F16]/80 dark:text-[#F1D995] dark:border-[#6E5824]',
    },
    {
      key: 'low',
      label: t('priority.low'),
      count: low,
      dotClass: 'bg-[#286D67] dark:bg-[#65CFC6]',
      barClass: 'bg-[#286D67] dark:bg-[#65CFC6]',
      cardClass:
        'border-[#9CD0B4]/80 bg-[#DCEFE4]/55 text-[#1D5C48] dark:bg-[#19382E]/80 dark:text-[#65CFC6] dark:border-[#286D67]',
    },
  ];

  return (
    <section
      aria-label={t('dashboard.priorityDist.title')}
      className="cs-overview-enter rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 space-y-4 shadow-[0_1px_3px_rgba(48,61,58,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
            {t('dashboard.priorityDist.title')}
          </h3>
          <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
            {t('dashboard.priorityDist.subtitle')}
          </p>
        </div>
        <span className="font-mono-num inline-flex items-center rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6] dark:bg-[#242E2B] px-3 py-1 text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE]">
          {t('dashboard.priorityDist.totalScored', { count: totalPrioritized })}
        </span>
      </div>

      {/* Horizontal segmented distribution bar */}
      <div className="h-2.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden flex gap-0.5 p-0.5">
        {totalPrioritized === 0 ? (
          <div className="h-full w-full rounded-full bg-[#E2D9C5]/60 dark:bg-[#2C3834]" />
        ) : (
          tiers
            .filter((tier) => tier.count > 0)
            .map((tier) => (
              <div
                key={tier.key}
                className={`cs-bar-grow-x h-full rounded-full ${tier.barClass}`}
                style={{ width: `${Math.max(4, (tier.count / totalPrioritized) * 100)}%` }}
                title={`${tier.label}: ${tier.count} (${pct(tier.count)}%)`}
              />
            ))
        )}
      </div>

      {/* 5 severity tiles including Overdue Issues */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {tiers.map((tier) => {
          const isSelected = activePriorityFilter === tier.key;
          return (
            <button
              key={tier.key}
              type="button"
              onClick={() =>
                onSelectPriority?.(isSelected ? 'all' : tier.key)
              }
              aria-pressed={isSelected}
              className={`text-left rounded-2xl border px-3.5 py-3 transition cursor-pointer ${tier.cardClass} ${
                isSelected ? 'ring-2 ring-[#286D67] dark:ring-[#65CFC6] ring-offset-1' : 'hover:brightness-97'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span className={`h-2 w-2 rounded-full ${tier.dotClass}`} aria-hidden="true" />
                  {tier.label}
                </span>
                <span className="font-mono-num text-[11px] font-semibold opacity-80">
                  {pct(tier.count)}%
                </span>
              </div>
              <div className="font-mono-num text-2xl font-bold mt-1.5">{tier.count}</div>
            </button>
          );
        })}

        <div className="rounded-2xl border border-[#E88D75]/65 bg-[#FBE4DF]/55 text-[#963626] dark:bg-[#40211D]/80 dark:text-[#F2A694] dark:border-[#8C4537] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold truncate">{t('authority.kpiOverdue')}</span>
            <ClockAlert className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
          </div>
          <div className="font-mono-num text-2xl font-bold mt-1.5">{overdue}</div>
        </div>
      </div>
    </section>
  );
}
