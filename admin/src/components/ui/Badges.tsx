import { useTranslation } from 'react-i18next';
import type { IssueStatus, PriorityLevel } from '../../types/database';

const STATUS_STYLES: Record<IssueStatus, string> = {
  reported:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  verified:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  assigned:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  in_progress:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  resolved:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  rejected:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

const STATUS_DOTS: Record<IssueStatus, string> = {
  reported: 'bg-slate-500',
  verified: 'bg-sky-600 dark:bg-sky-400',
  assigned: 'bg-indigo-600 dark:bg-indigo-400',
  in_progress: 'bg-amber-500 dark:bg-amber-400',
  resolved: 'bg-emerald-600 dark:bg-emerald-400',
  rejected: 'bg-rose-600 dark:bg-rose-400',
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOTS[status]}`} aria-hidden="true" />
      {t(`status.${status}`)}
    </span>
  );
}

const PRIORITY_STYLES: Record<PriorityLevel, string> = {
  critical:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  high: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  medium:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  low: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function PriorityBadge({
  level,
  score,
}: {
  level: PriorityLevel | null;
  score: number | null;
}) {
  const { t } = useTranslation();

  if (!level) {
    return (
      <span
        title={t('priority.pendingTooltip')}
        className="inline-flex items-center rounded-md border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
      >
        {t('priority.pendingBackend')}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PRIORITY_STYLES[level]}`}
    >
      <span>{t(`priority.${level}`)}</span>
      {score !== null && (
        <span className="font-mono-num text-[11px] opacity-80">{Math.round(score)}</span>
      )}
    </span>
  );
}

export function SeverityMeter({ value }: { value: number }) {
  const clamped = Math.max(1, Math.min(5, Math.round(value)));
  const activeColor =
    clamped >= 5
      ? 'bg-red-600'
      : clamped === 4
        ? 'bg-amber-500'
        : clamped === 3
          ? 'bg-sky-500'
          : 'bg-slate-400';

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`${clamped}/5`}>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-2.5 w-1.5 rounded-[2px] ${
              step <= clamped ? activeColor : 'bg-slate-200 dark:bg-slate-700'
            }`}
          />
        ))}
      </div>
      <span className="font-mono-num text-xs font-medium text-slate-600 dark:text-slate-300">
        {clamped}/5
      </span>
    </div>
  );
}
