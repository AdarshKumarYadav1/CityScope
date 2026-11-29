import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PriorityFactorBreakdown, PriorityLevel } from '../lib/citizenApi';
import { Card, PriorityBadge } from './ui';

interface PriorityBreakdownCardProps {
  score: number | null;
  level: PriorityLevel | null;
  breakdown: PriorityFactorBreakdown | null;
}

export function PriorityBreakdownCard({
  score,
  level,
  breakdown,
}: PriorityBreakdownCardProps) {
  const { t } = useTranslation();

  if (score === null && !level) {
    return null;
  }

  const rows: Array<{
    key: string;
    label: string;
    detail: string;
    pts: number;
    max: number;
    barColor: string;
  }> = [];

  if (breakdown?.urgency_severity) {
    rows.push({
      key: 'urgency_severity',
      label: t('priority.factors.urgencySeverity'),
      detail: t('priority.factors.urgencySeverityDetail', {
        urgency: t(
          breakdown.urgency_severity.urgency === 3
            ? 'report.urgencyHigh'
            : breakdown.urgency_severity.urgency === 1
              ? 'report.urgencyLow'
              : 'report.urgencyMedium'
        ),
        severity: breakdown.urgency_severity.severity,
      }),
      pts: breakdown.urgency_severity.score,
      max: breakdown.urgency_severity.max,
      barColor: 'bg-[#286D67]',
    });
  }

  if (breakdown?.people_affected) {
    rows.push({
      key: 'people_affected',
      label: t('priority.factors.peopleAffected'),
      detail: t('priority.factors.peopleAffectedDetail', {
        count: breakdown.people_affected.value,
        cap: breakdown.people_affected.cap,
      }),
      pts: breakdown.people_affected.score,
      max: breakdown.people_affected.max,
      barColor: 'bg-[#7952A6]',
    });
  }

  if (breakdown?.community_support) {
    rows.push({
      key: 'community_support',
      label: t('priority.factors.communitySupport'),
      detail: t('priority.factors.communitySupportDetail', {
        count: breakdown.community_support.value,
      }),
      pts: breakdown.community_support.score,
      max: breakdown.community_support.max,
      barColor: 'bg-[#286D67]',
    });
  }

  if (breakdown?.geographic_recurrence) {
    rows.push({
      key: 'geographic_recurrence',
      label: t('priority.factors.geographicRecurrence'),
      detail: t('priority.factors.geographicRecurrenceDetail', {
        count: breakdown.geographic_recurrence.value,
        meters: breakdown.geographic_recurrence.radius_meters,
      }),
      pts: breakdown.geographic_recurrence.score,
      max: breakdown.geographic_recurrence.max,
      barColor: 'bg-[#6478BD]',
    });
  }

  if (breakdown?.issue_age) {
    rows.push({
      key: 'issue_age',
      label: t('priority.factors.issueAge'),
      detail: t('priority.factors.issueAgeDetail', {
        days: Math.round(breakdown.issue_age.days),
      }),
      pts: breakdown.issue_age.score,
      max: breakdown.issue_age.max,
      barColor: 'bg-[#C9962B]',
    });
  }

  if (breakdown?.overdue_deadline) {
    rows.push({
      key: 'overdue_deadline',
      label: t('priority.factors.overdueDeadline'),
      detail: breakdown.overdue_deadline.is_overdue
        ? t('priority.factors.overdueActive')
        : t('priority.factors.overdueNone'),
      pts: breakdown.overdue_deadline.score,
      max: breakdown.overdue_deadline.max,
      barColor: breakdown.overdue_deadline.is_overdue ? 'bg-[#D95D48]' : 'bg-[#CFC2A8]',
    });
  }

  return (
    <Card className="p-4">
      <View className="flex-row items-center justify-between gap-2 flex-wrap mb-3">
        <View className="flex-1 min-w-[180px]">
          <Text className="text-sm font-bold text-foreground">
            {t('priority.breakdownTitle')}
          </Text>
          <Text className="text-xs text-muted mt-0.5">{t('priority.breakdownSubtitle')}</Text>
        </View>
        <PriorityBadge level={level} score={score} />
      </View>

      <View className="gap-3">
        {rows.map((row) => {
          const pct = row.max > 0 ? Math.min(100, Math.max(0, Math.round((row.pts / row.max) * 100))) : 0;
          return (
            <View key={row.key}>
              <View className="flex-row items-center justify-between gap-2 mb-1">
                <Text className="text-xs font-semibold text-foreground">{row.label}</Text>
                <Text className="text-xs font-bold text-foreground">
                  {row.pts.toFixed(1)} / {row.max}
                </Text>
              </View>
              <View className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden">
                <View style={{ width: `${pct}%` }} className={`h-full rounded-full ${row.barColor}`} />
              </View>
              <Text className="text-[11px] text-muted mt-1">{row.detail}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
