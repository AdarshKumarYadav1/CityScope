import { useTranslation } from 'react-i18next';
import type { IssueStatus, PriorityLevel } from '../../types/database';

const STATUS_STYLES: Record<IssueStatus, string> = {
  reported:
    'bg-[#EFE7D6] text-[#303D3A] border-[#D9CEB7] dark:bg-[#242E2B] dark:text-[#E2DCD0] dark:border-[#364440]',
  verified:
    'bg-[#E6ECFA] text-[#3B4B85] border-[#A9B6E8] dark:bg-[#232B47] dark:text-[#C5CFF5] dark:border-[#415087]',
  assigned:
    'bg-[#EDE4F6] text-[#59367B] border-[#C9B3E3] dark:bg-[#312145] dark:text-[#D9C6F0] dark:border-[#59367B]',
  in_progress:
    'bg-[#FAF0CE] text-[#7A5714] border-[#F1D995] dark:bg-[#3A2F16] dark:text-[#F1D995] dark:border-[#6E5824]',
  resolved:
    'bg-[#DCEFE4] text-[#1D5C48] border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]',
  rejected:
    'bg-[#FBE4DF] text-[#963626] border-[#E88D75] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]',
};

const STATUS_DOTS: Record<IssueStatus, string> = {
  reported: 'bg-[#6E7D78]',
  verified: 'bg-[#6478BD]',
  assigned: 'bg-[#7952A6]',
  in_progress: 'bg-[#C9962B]',
  resolved: 'bg-[#286D67] dark:bg-[#65CFC6]',
  rejected: 'bg-[#E88D75]',
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOTS[status]}`} aria-hidden="true" />
      {t(`status.${status}`)}
    </span>
  );
}

const PRIORITY_STYLES: Record<PriorityLevel, string> = {
  critical:
    'bg-[#FBE4DF] text-[#963626] border-[#E88D75] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]',
  high: 'bg-[#FCE9D8] text-[#9A4B16] border-[#E8A975] dark:bg-[#3E2716] dark:text-[#F3B583] dark:border-[#854D22]',
  medium:
    'bg-[#FAF0CE] text-[#7A5714] border-[#F1D995] dark:bg-[#3A2F16] dark:text-[#F1D995] dark:border-[#6E5824]',
  low: 'bg-[#DCEFE4] text-[#1D5C48] border-[#C9DECE] dark:bg-[#19382E] dark:text-[#9FD8BF] dark:border-[#286D67]',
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
        className="inline-flex items-center rounded-lg border border-dashed border-[#CFC2A8] dark:border-[#3E4D48] bg-[#F7F2E6] dark:bg-[#242E2B] px-2 py-0.5 text-[11px] font-medium text-[#6E7D78] dark:text-[#97A6A0] whitespace-nowrap"
      >
        {t('priority.pendingBackend')}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${PRIORITY_STYLES[level]}`}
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
      ? 'bg-[#D95D48]'
      : clamped === 4
        ? 'bg-[#E88D75]'
        : clamped === 3
          ? 'bg-[#D4A73C]'
          : 'bg-[#286D67] dark:bg-[#65CFC6]';

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`${clamped}/5`}>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-2.5 w-1.5 rounded-[2px] ${
              step <= clamped ? activeColor : 'bg-[#E2D9C5] dark:bg-[#364440]'
            }`}
          />
        ))}
      </div>
      <span className="font-mono-num text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE]">
        {clamped}/5
      </span>
    </div>
  );
}
