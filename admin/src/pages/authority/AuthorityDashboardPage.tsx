import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAuthorityData } from '../../context/AuthorityContext';
import { formatRelativePending, getLocalizedName } from '../../lib/format';
import { compareByPriorityQueue } from '../../lib/priority';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../../components/ui/Badges';
import { CardGridSkeleton, EmptyState, ErrorBanner } from '../../components/ui/States';
import { MetricCard } from '../../components/overview/MetricCard';
import { StatusAnalytics } from '../../components/overview/StatusAnalytics';
import { useCountUp } from '../../components/overview/useCountUp';
import type { LanguageCode } from '../../types/database';

export function AuthorityDashboardPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const { profile, session } = useAuth();
  const {
    issues,
    categories,
    departments,
    cities,
    assignments,
    globalSearch,
    loading,
    error,
    backendReady,
    refreshAll,
  } = useAuthorityData();

  const [snapshotDate] = useState(() => new Date());
  const todayFormatted = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(snapshotDate);

  const displayName = profile?.full_name || session?.user.email || t('common.authority');
  const categoriesById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );
  const departmentsById = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d])),
    [departments]
  );
  const citiesById = useMemo(() => Object.fromEntries(cities.map((c) => [c.id, c])), [cities]);

  const [mountTimeMs] = useState(() => Date.now());
  const kpis = useMemo(() => {
    const openIssues = issues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected');
    const total = issues.length;
    const critical = openIssues.filter((i) => i.priority_level === 'critical').length;
    const high = openIssues.filter((i) => i.priority_level === 'high').length;
    const medium = openIssues.filter((i) => i.priority_level === 'medium').length;
    const low = openIssues.filter((i) => i.priority_level === 'low').length;
    const resolved = issues.filter((i) => i.status === 'resolved').length;
    const rejected = issues.filter((i) => i.status === 'rejected').length;
    const openCount = openIssues.length;
    const overdue = openIssues.filter((i) => i.isOverdue).length;
    const sevenDaysAgo = mountTimeMs - 7 * 86400000;
    const recentlyUpdated = issues.filter(
      (i) => new Date(i.updated_at).getTime() >= sevenDaysAgo
    ).length;
    return {
      total,
      openCount,
      critical,
      high,
      medium,
      low,
      overdue,
      recentlyUpdated,
      resolved,
      rejected,
    };
  }, [issues, mountTimeMs]);

  const totalAnimated = useCountUp(kpis.total);
  const openTotal = Math.max(1, kpis.openCount);
  const openPct = (val: number) => (kpis.openCount > 0 ? Math.round((val / openTotal) * 100) : 0);

  const recentIssues = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return [...issues]
      .filter((i) => i.status !== 'resolved' && i.status !== 'rejected')
      .filter((i) => {
        if (!q) return true;
        const cat = categoriesById[i.category_id];
        return [
          i.id,
          i.title,
          i.locality ?? '',
          i.location_name ?? '',
          getLocalizedName(cat, lang),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort(compareByPriorityQueue)
      .slice(0, 8);
  }, [issues, globalSearch, categoriesById, lang]);

  const prioritySegments = [
    { key: 'critical', count: kpis.critical, color: 'bg-[#D95D48]' },
    { key: 'high', count: kpis.high, color: 'bg-[#D97724]' },
    { key: 'medium', count: kpis.medium, color: 'bg-[#D4A73C]' },
    { key: 'low', count: kpis.low, color: 'bg-[#286D67] dark:bg-[#65CFC6]' },
  ].filter((seg) => seg.count > 0);

  return (
    <div className="space-y-6">
      {/* Editorial Authority Header matching Admin Overview */}
      <header className="cs-overview-enter flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#E2D9C5] dark:border-[#2C3834] pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8]/80 dark:bg-[#1B2321]/80 px-2.5 py-0.5 text-[#286D67] dark:text-[#65CFC6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#286D67] dark:bg-[#65CFC6]" aria-hidden="true" />
              {t('authority.portalTitle')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8]/80 dark:bg-[#1B2321]/80 px-2.5 py-0.5 text-[#6E7D78] dark:text-[#97A6A0]">
              <CalendarDays className="h-3 w-3" aria-hidden="true" />
              {t('dashboard.reportingLive')} · {todayFormatted}
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
            {t('dashboard.welcome', { name: displayName })}
          </h1>
          <p className="text-xs sm:text-sm text-[#52615D] dark:text-[#CBD4CE] max-w-2xl">
            {t('authority.portalSubtitle')}
          </p>
        </div>

        <Link
          to="/authority/issues"
          className="cs-comic-btn inline-flex h-9 items-center gap-2 rounded-xl bg-[#286D67] px-4 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] w-fit shadow-[0_1px_2px_rgba(40,109,103,0.18)] shrink-0"
        >
          <span>{t('authority.viewAllIssues')}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>

      {!backendReady && (
        <div className="rounded-2xl border border-[#F1D995] dark:border-[#6E5824] bg-[#FAF0CE]/85 dark:bg-[#3A2F16]/85 backdrop-blur-xl px-4 py-3 text-xs font-medium text-[#7A5714] dark:text-[#F1D995]">
          {t('accounts.migrationNotice')}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {/* Hierarchical KPI Grid matching Admin Overview */}
      {loading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <section aria-label="Authority Key Metrics" className="cs-overview-enter space-y-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            {/* Hero Total Assigned Card */}
            <div className="lg:col-span-5 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-6 shadow-[0_2px_8px_rgba(48,61,58,0.04)] flex flex-col justify-between relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#C9DECE]/45 dark:bg-[#286D67]/20"
              />

              <div className="relative z-10 flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#286D67] dark:text-[#65CFC6]">
                    {t('authority.kpiAssigned')}
                  </span>
                  <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0] mt-0.5">
                    {t('authority.portalSubtitle')}
                  </p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFE7D6] dark:bg-[#242E2B] text-[#286D67] dark:text-[#65CFC6] border border-[#E2D9C5] dark:border-[#2C3834]">
                  <ClipboardList className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>

              <div className="relative z-10 my-5 flex items-baseline gap-3">
                <div className="font-display font-mono-num text-5xl sm:text-6xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
                  {totalAnimated}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE7D6]/85 dark:bg-[#242E2B] px-2.5 py-0.5 text-[11px] font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                    <span className="font-mono-num font-bold">{kpis.openCount}</span>
                    <span>{t('dashboard.openIssues')}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEFE4] dark:bg-[#19382E] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D5C48] dark:text-[#65CFC6]">
                    <span className="font-mono-num font-bold">{kpis.resolved}</span>
                    <span>{t('dashboard.closedIssues')}</span>
                  </span>
                </div>
              </div>

              <div className="relative z-10 space-y-2">
                <div className="h-2.5 w-full rounded-full bg-[#EFE7D6] dark:bg-[#242E2B] overflow-hidden flex gap-0.5 p-0.5">
                  {prioritySegments.length === 0 ? (
                    <div className="h-full w-full rounded-full bg-[#E2D9C5]/60 dark:bg-[#2C3834]" />
                  ) : (
                    prioritySegments.map((seg) => (
                      <div
                        key={seg.key}
                        className={`cs-bar-grow-x h-full rounded-full ${seg.color}`}
                        style={{ width: `${Math.max(4, (seg.count / openTotal) * 100)}%` }}
                      />
                    ))
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                  <span>
                    {t('priority.critical')}:{' '}
                    <strong className="font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">
                      {kpis.critical}
                    </strong>
                  </span>
                  <span>
                    {t('priority.high')}:{' '}
                    <strong className="font-mono-num text-[#303D3A] dark:text-[#F4EFE3]">
                      {kpis.high}
                    </strong>
                  </span>
                  <span>
                    {t('authority.kpiOverdue')}:{' '}
                    <strong className="font-mono-num text-[#963626] dark:text-[#F2A694]">
                      {kpis.overdue}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* 2x2 Priority Severity Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <MetricCard
                label={t('authority.kpiCritical')}
                value={kpis.critical}
                subtitle={t('priority.critical')}
                icon={AlertOctagon}
                iconBadgeClass="text-[#963626] bg-[#FBE4DF] dark:text-[#F2A694] dark:bg-[#40211D]"
                barColorClass="bg-[#D95D48]"
                sharePercent={openPct(kpis.critical)}
                shareLabel={`${openPct(kpis.critical)}%`}
              />
              <MetricCard
                label={t('authority.kpiHigh')}
                value={kpis.high}
                subtitle={t('priority.high')}
                icon={Flame}
                iconBadgeClass="text-[#9A4B16] bg-[#FCE9D8] dark:text-[#F3B583] dark:bg-[#3E2716]"
                barColorClass="bg-[#D97724]"
                sharePercent={openPct(kpis.high)}
                shareLabel={`${openPct(kpis.high)}%`}
              />
              <MetricCard
                label={t('authority.kpiMedium')}
                value={kpis.medium}
                subtitle={t('priority.medium')}
                icon={Clock}
                iconBadgeClass="text-[#7A5714] bg-[#FAF0CE] dark:text-[#F1D995] dark:bg-[#3A2F16]"
                barColorClass="bg-[#D4A73C]"
                sharePercent={openPct(kpis.medium)}
                shareLabel={`${openPct(kpis.medium)}%`}
              />
              <MetricCard
                label={t('authority.kpiLow')}
                value={kpis.low}
                subtitle={t('priority.low')}
                icon={ShieldAlert}
                iconBadgeClass="text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]"
                barColorClass="bg-[#286D67] dark:bg-[#65CFC6]"
                sharePercent={openPct(kpis.low)}
                shareLabel={`${openPct(kpis.low)}%`}
              />
            </div>
          </div>

          {/* Secondary Compact Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <MetricCard
              compact
              label={t('authority.kpiOverdue')}
              value={kpis.overdue}
              subtitle={t('authority.overdueBadge')}
              icon={AlertTriangle}
              iconBadgeClass="text-[#963626] bg-[#FBE4DF] dark:text-[#E88D75] dark:bg-[#40211D]"
            />
            <MetricCard
              compact
              label={t('authority.kpiRecentlyUpdated')}
              value={kpis.recentlyUpdated}
              subtitle={t('issues.last7Days')}
              icon={Activity}
              iconBadgeClass="text-[#3B4B85] bg-[#E6ECFA] dark:text-[#A9B6E8] dark:bg-[#232B47]"
            />
            <MetricCard
              compact
              label={t('authority.kpiResolved')}
              value={kpis.resolved}
              subtitle={t('dashboard.kpi.resolvedSub')}
              icon={CheckCircle2}
              iconBadgeClass="text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]"
            />
          </div>
        </section>
      )}

      {/* Priority Queue + Contrasting Dark Status Donut Analytics & Scope Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl overflow-hidden shadow-[0_1px_3px_rgba(48,61,58,0.04)] flex flex-col">
          <div className="px-5 py-4 border-b border-[#EFE7D6] dark:border-[#2C3834] flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('authority.recentTitle')}
            </h2>
            <Link
              to="/authority/issues"
              className="text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:underline"
            >
              {t('authority.viewAllIssues')}
            </Link>
          </div>

          {recentIssues.length === 0 ? (
            <div className="p-6">
              <EmptyState title={t('common.noData')} />
            </div>
          ) : (
            <div className="divide-y divide-[#EFE7D6] dark:divide-[#26312E]">
              {recentIssues.map((issue) => {
                const cat = categoriesById[issue.category_id];
                const dept = issue.department_id ? departmentsById[issue.department_id] : null;
                return (
                  <Link
                    key={issue.id}
                    to={`/authority/issues/${issue.id}`}
                    className="block p-4 hover:bg-[#F7F2E6]/70 dark:hover:bg-[#242E2B]/70 transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                        <StatusBadge status={issue.status} />
                        {issue.isOverdue && (
                          <span className="inline-flex items-center rounded-lg bg-[#FBE4DF] border border-[#E88D75] px-2 py-0.5 text-[11px] font-semibold text-[#963626] dark:bg-[#40211D] dark:border-[#8C4537] dark:text-[#F2A694]">
                            {t('authority.overdueBadge')}
                          </span>
                        )}
                        <span className="text-xs font-medium text-[#52615D] dark:text-[#CBD4CE]">
                          {getLocalizedName(cat, lang)}
                        </span>
                      </div>
                      <span className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">
                        {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                          {issue.title}
                        </h3>
                        <p className="text-xs text-[#52615D] dark:text-[#CBD4CE] mt-0.5">
                          {dept ? getLocalizedName(dept, lang) : ''} •{' '}
                          {t('issues.supportersLabel', { count: issue.supporter_count })} •{' '}
                          {issue.total_people_affected} {t('dashboard.priorityQueue.columns.affected')}
                        </p>
                      </div>
                      <SeverityMeter value={issue.effective_severity} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-5">
          {!loading && <StatusAnalytics issues={issues} />}

          <section className="rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 space-y-4 shadow-[0_1px_3px_rgba(48,61,58,0.04)]">
            <h2 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('authority.workloadTitle')}
            </h2>

            <div className="space-y-2.5">
              {assignments.map((assign) => {
                const dept = departmentsById[assign.department_id];
                const city = assign.city_id ? citiesById[assign.city_id] : null;
                const scopedCount = issues.filter(
                  (i) =>
                    i.department_id === assign.department_id &&
                    (!assign.city_id || i.city_id === assign.city_id) &&
                    i.status !== 'resolved' &&
                    i.status !== 'rejected'
                ).length;

                return (
                  <div
                    key={assign.id}
                    className="rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {dept ? getLocalizedName(dept, lang) : assign.department_id}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-[#286D67] dark:text-[#65CFC6]">
                        {scopedCount}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                      {city ? getLocalizedName(city, lang) : t('authority.allCitiesScope')}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
