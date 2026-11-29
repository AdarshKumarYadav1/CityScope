import { useTranslation } from 'react-i18next';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Layers,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { MetricCard } from './MetricCard';
import { useCountUp } from './useCountUp';

export interface OverviewKpis {
  total: number;
  pending: number;
  verified: number;
  inProgress: number;
  resolved: number;
  highSeverityOpen: number;
  critical: number | null;
  citizenCount: number;
  authorityCount: number;
}

interface PrimaryMetricsProps {
  kpis: OverviewKpis;
  assignedCount: number;
  rejectedCount: number;
}

/**
 * Hierarchical KPI grid pairing a prominent Total Issues anchor card
 * with 4 modular lifecycle cards and a 3-metric secondary strip.
 */
export function PrimaryMetrics({
  kpis,
  assignedCount,
  rejectedCount,
}: PrimaryMetricsProps) {
  const { t } = useTranslation();
  const totalAnimated = useCountUp(kpis.total);

  const openCount = Math.max(0, kpis.total - kpis.resolved - rejectedCount);
  const pct = (part: number) => (kpis.total > 0 ? Math.round((part / kpis.total) * 100) : 0);

  // Stacked lifecycle bar segments derived purely from real status counts
  const segments = [
    { key: 'reported', count: kpis.pending, color: 'bg-[#E5B84B]' },
    { key: 'verified', count: kpis.verified, color: 'bg-[#8E9FE0]' },
    { key: 'assigned', count: assignedCount, color: 'bg-[#7952A6]' },
    { key: 'in_progress', count: kpis.inProgress, color: 'bg-[#D97724]' },
    { key: 'resolved', count: kpis.resolved, color: 'bg-[#286D67] dark:bg-[#65CFC6]' },
  ].filter((seg) => seg.count > 0);

  return (
    <section aria-label="Key Metrics" className="cs-overview-enter space-y-3.5">
      {/* Row 1: Prominent Total Issues Hero Card + 2x2 Lifecycle Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Hero Total Issues Card */}
        <div className="lg:col-span-5 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-6 shadow-[0_2px_8px_rgba(48,61,58,0.04)] flex flex-col justify-between relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#C9DECE]/45 dark:bg-[#286D67]/20"
          />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#286D67] dark:text-[#65CFC6]">
                {t('dashboard.kpi.total')}
              </span>
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
                {t('dashboard.kpi.totalSub')}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFE7D6] dark:bg-[#242E2B] text-[#286D67] dark:text-[#65CFC6] border border-[#E2D9C5] dark:border-[#2C3834]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>

          <div className="relative z-10 my-5 flex items-baseline gap-3">
            <div className="font-display font-mono-num text-5xl sm:text-6xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
              {totalAnimated}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE7D6]/85 dark:bg-[#242E2B] px-2.5 py-0.5 text-[11px] font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                <span className="font-mono-num font-bold">{openCount}</span>
                <span>{t('dashboard.openIssues')}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEFE4] dark:bg-[#19382E] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D5C48] dark:text-[#65CFC6]">
                <span className="font-mono-num font-bold">{kpis.resolved}</span>
                <span>{t('dashboard.closedIssues')}</span>
              </span>
            </div>
          </div>

          {/* Live status proportion spark strip */}
          <div className="relative z-10 space-y-2">
            <div className="h-2.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden flex gap-0.5 p-0.5">
              {segments.length === 0 ? (
                <div className="h-full w-full rounded-full bg-[#E2D9C5]/60 dark:bg-[#2C3834]" />
              ) : (
                segments.map((seg) => (
                  <div
                    key={seg.key}
                    className={`cs-bar-grow-x h-full rounded-full ${seg.color}`}
                    style={{ width: `${Math.max(4, (seg.count / Math.max(1, kpis.total)) * 100)}%` }}
                    title={`${t(`status.${seg.key}`)}: ${seg.count}`}
                  />
                ))
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E5B84B]" aria-hidden="true" />
                {t('status.reported')}: <strong className="font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">{kpis.pending}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#D97724]" aria-hidden="true" />
                {t('status.in_progress')}: <strong className="font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">{kpis.inProgress}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#286D67] dark:bg-[#65CFC6]" aria-hidden="true" />
                {t('status.resolved')}: <strong className="font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">{kpis.resolved}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* 2x2 Lifecycle KPI Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <MetricCard
            label={t('dashboard.kpi.pending')}
            value={kpis.pending}
            subtitle={t('dashboard.kpi.pendingSub')}
            icon={Clock}
            iconBadgeClass="text-[#7A5714] bg-[#FAF0CE] dark:text-[#F1D995] dark:bg-[#3A2F16]"
            barColorClass="bg-[#D4A73C]"
            sharePercent={pct(kpis.pending)}
            shareLabel={t('dashboard.shareOfTotal', { pct: pct(kpis.pending) })}
          />
          <MetricCard
            label={t('dashboard.kpi.verified')}
            value={kpis.verified}
            subtitle={t('dashboard.kpi.verifiedSub')}
            icon={ShieldCheck}
            iconBadgeClass="text-[#3B4B85] bg-[#E6ECFA] dark:text-[#A9B6E8] dark:bg-[#232B47]"
            barColorClass="bg-[#8E9FE0]"
            sharePercent={pct(kpis.verified)}
            shareLabel={t('dashboard.shareOfTotal', { pct: pct(kpis.verified) })}
          />
          <MetricCard
            label={t('dashboard.kpi.inProgress')}
            value={kpis.inProgress}
            subtitle={t('dashboard.kpi.inProgressSub')}
            icon={Wrench}
            iconBadgeClass="text-[#59367B] bg-[#EDE4F6] dark:text-[#C9B3E3] dark:bg-[#312145]"
            barColorClass="bg-[#7952A6]"
            sharePercent={pct(kpis.inProgress)}
            shareLabel={t('dashboard.shareOfTotal', { pct: pct(kpis.inProgress) })}
          />
          <MetricCard
            label={t('dashboard.kpi.resolved')}
            value={kpis.resolved}
            subtitle={t('dashboard.kpi.resolvedSub')}
            icon={CheckCircle2}
            iconBadgeClass="text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]"
            barColorClass="bg-[#286D67] dark:bg-[#65CFC6]"
            sharePercent={pct(kpis.resolved)}
            shareLabel={t('dashboard.shareOfTotal', { pct: pct(kpis.resolved) })}
          />
        </div>
      </div>

      {/* Row 2: Compact Secondary Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <MetricCard
          compact
          label={t('dashboard.kpi.critical')}
          value={kpis.critical}
          subtitle={
            kpis.critical !== null
              ? t('dashboard.kpi.severityHighSub')
              : `${t('dashboard.kpi.criticalSub')} (${kpis.highSeverityOpen} ≥4/5)`
          }
          icon={AlertOctagon}
          iconBadgeClass="text-[#963626] bg-[#FBE4DF] dark:text-[#E88D75] dark:bg-[#40211D]"
        />
        <MetricCard
          compact
          label={t('dashboard.kpi.citizens')}
          value={kpis.citizenCount}
          subtitle={t('dashboard.kpi.citizensSub')}
          icon={Users}
          iconBadgeClass="text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]"
        />
        <MetricCard
          compact
          label={t('dashboard.kpi.authorities')}
          value={kpis.authorityCount}
          subtitle={t('dashboard.kpi.authoritiesSub')}
          icon={ShieldCheck}
          iconBadgeClass="text-[#59367B] bg-[#EDE4F6] dark:text-[#C9B3E3] dark:bg-[#312145]"
        />
      </div>
    </section>
  );
}
