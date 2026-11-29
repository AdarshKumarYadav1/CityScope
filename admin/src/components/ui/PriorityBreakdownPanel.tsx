import { useTranslation } from 'react-i18next';
import { PriorityBadge } from './Badges';
import type { PriorityBreakdown, PriorityLevel } from '../../types/database';

interface PriorityBreakdownPanelProps {
  score: number | null;
  level: PriorityLevel | null;
  breakdown?: PriorityBreakdown | null;
  readOnlyNotice?: string;
}

export function PriorityBreakdownPanel({
  score,
  level,
  breakdown,
  readOnlyNotice,
}: PriorityBreakdownPanelProps) {
  const { t } = useTranslation();

  if (score === null && !level) {
    return (
      <div className="rounded-xl border border-dashed border-[#CFC2A8] dark:border-[#3E4D48] bg-[#F7F2E6]/70 dark:bg-[#242E2B] p-3 text-xs text-[#52615D] dark:text-[#CBD4CE]">
        {t('priority.pendingTooltip')}
      </div>
    );
  }

  const factors = [
    breakdown?.urgency_severity && {
      key: 'urgency_severity',
      label: t('priority.factors.urgencySeverity'),
      detail: t('priority.factors.urgencySeverityDetail', {
        urgency: t(`urgency.${breakdown.urgency_severity.urgency}`),
        severity: breakdown.urgency_severity.severity,
      }),
      score: breakdown.urgency_severity.score,
      max: breakdown.urgency_severity.max,
      bar: 'bg-[#286D67] dark:bg-[#65CFC6]',
    },
    breakdown?.people_affected && {
      key: 'people_affected',
      label: t('priority.factors.peopleAffected'),
      detail: t('priority.factors.peopleAffectedDetail', {
        count: breakdown.people_affected.value,
        cap: breakdown.people_affected.cap,
      }),
      score: breakdown.people_affected.score,
      max: breakdown.people_affected.max,
      bar: 'bg-[#7952A6]',
    },
    breakdown?.community_support && {
      key: 'community_support',
      label: t('priority.factors.communitySupport'),
      detail: t('priority.factors.communitySupportDetail', {
        count: breakdown.community_support.value,
        cap: breakdown.community_support.cap,
      }),
      score: breakdown.community_support.score,
      max: breakdown.community_support.max,
      bar: 'bg-[#286D67] dark:bg-[#65CFC6]',
    },
    breakdown?.geographic_recurrence && {
      key: 'geographic_recurrence',
      label: t('priority.factors.geographicRecurrence'),
      detail: t('priority.factors.geographicRecurrenceDetail', {
        count: breakdown.geographic_recurrence.value,
        meters: breakdown.geographic_recurrence.radius_meters,
      }),
      score: breakdown.geographic_recurrence.score,
      max: breakdown.geographic_recurrence.max,
      bar: 'bg-[#6478BD]',
    },
    breakdown?.issue_age && {
      key: 'issue_age',
      label: t('priority.factors.issueAge'),
      detail: t('priority.factors.issueAgeDetail', {
        days: Math.round(breakdown.issue_age.days),
        cap: breakdown.issue_age.cap_days,
      }),
      score: breakdown.issue_age.score,
      max: breakdown.issue_age.max,
      bar: 'bg-[#D4A73C]',
    },
    breakdown?.overdue_deadline && {
      key: 'overdue_deadline',
      label: t('priority.factors.overdueDeadline'),
      detail: breakdown.overdue_deadline.is_overdue
        ? t('priority.factors.overdueActive')
        : t('priority.factors.overdueNone'),
      score: breakdown.overdue_deadline.score,
      max: breakdown.overdue_deadline.max,
      bar: breakdown.overdue_deadline.is_overdue
        ? 'bg-[#D95D48]'
        : 'bg-[#CFC2A8] dark:bg-[#3E4D48]',
    },
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    detail: string;
    score: number;
    max: number;
    bar: string;
  }>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
            {t('priority.breakdownTitle')}
          </div>
          {score !== null && (
            <div className="font-mono-num text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3] mt-0.5">
              {t('priority.scoreOutOf100', { score: score.toFixed(1) })}
            </div>
          )}
        </div>
        <PriorityBadge level={level} score={score} />
      </div>

      {factors.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {factors.map((f) => {
            const pct = f.max > 0 ? Math.min(100, Math.max(0, Math.round((f.score / f.max) * 100))) : 0;
            return (
              <div
                key={f.key}
                className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                    {f.label}
                  </span>
                  <span className="font-mono-num font-bold text-[#286D67] dark:text-[#65CFC6]">
                    {f.score.toFixed(1)} / {f.max}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#1B2321] overflow-hidden">
                  <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${f.bar}`} />
                </div>
                <p className="text-[11px] text-[#52615D] dark:text-[#CBD4CE]">{f.detail}</p>
              </div>
            );
          })}
        </div>
      )}

      {readOnlyNotice && (
        <p className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">{readOnlyNotice}</p>
      )}
    </div>
  );
}
