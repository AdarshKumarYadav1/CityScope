import type { LucideIcon } from 'lucide-react';
import { useCountUp } from './useCountUp';

interface MetricCardProps {
  label: string;
  value: number | null;
  subtitle: string;
  icon: LucideIcon;
  iconBadgeClass: string;
  barColorClass?: string;
  sharePercent?: number | null;
  shareLabel?: string;
  compact?: boolean;
}

/**
 * Modular warm-ivory metric card with optional proportional progress indicator
 * grounded strictly in live counts.
 */
export function MetricCard({
  label,
  value,
  subtitle,
  icon: Icon,
  iconBadgeClass,
  barColorClass = 'bg-[#286D67] dark:bg-[#65CFC6]',
  sharePercent = null,
  shareLabel,
  compact = false,
}: MetricCardProps) {
  const animated = useCountUp(value ?? 0);
  const displayValue = value === null ? '—' : String(animated);

  return (
    <div
      className={`group rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl ${
        compact ? 'px-4 py-3.5' : 'p-4 sm:p-5'
      } shadow-[0_1px_3px_rgba(48,61,58,0.04)] hover:border-[#CFC2A8] dark:hover:border-[#3E4D48] transition-colors flex flex-col justify-between`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <span className="text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] leading-snug">
          {label}
        </span>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconBadgeClass}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div
          className={`font-mono-num font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3] ${
            compact ? 'text-2xl' : 'text-3xl'
          }`}
        >
          {displayValue}
        </div>
        {shareLabel && (
          <span className="font-mono-num text-[11px] font-semibold text-[#6E7D78] dark:text-[#97A6A0]">
            {shareLabel}
          </span>
        )}
      </div>

      <div className="mt-2 space-y-2">
        {sharePercent !== null && (
          <div className="h-1.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden">
            <div
              className={`cs-bar-grow-x h-full rounded-full ${barColorClass}`}
              style={{ width: `${Math.max(0, Math.min(100, sharePercent))}%` }}
            />
          </div>
        )}
        <div className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0] truncate">{subtitle}</div>
      </div>
    </div>
  );
}
