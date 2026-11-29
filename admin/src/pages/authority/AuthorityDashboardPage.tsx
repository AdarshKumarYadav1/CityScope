import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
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
    loading,
    error,
    backendReady,
    refreshAll,
  } = useAuthorityData();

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
    const overdue = openIssues.filter((i) => i.isOverdue).length;
    const sevenDaysAgo = mountTimeMs - 7 * 86400000;
    const recentlyUpdated = issues.filter(
      (i) => new Date(i.updated_at).getTime() >= sevenDaysAgo
    ).length;
    return { total, critical, high, medium, low, overdue, recentlyUpdated, resolved };
  }, [issues, mountTimeMs]);

  const recentIssues = useMemo(
    () =>
      [...issues]
        .filter((i) => i.status !== 'resolved' && i.status !== 'rejected')
        .sort(compareByPriorityQueue)
        .slice(0, 8),
    [issues]
  );

  const cards = [
    {
      label: t('authority.kpiAssigned'),
      value: kpis.total,
      icon: ClipboardList,
      accent: 'text-[#303D3A] bg-[#EFE7D6] dark:text-[#F4EFE3] dark:bg-[#242E2B]',
    },
    {
      label: t('authority.kpiCritical'),
      value: kpis.critical,
      icon: AlertOctagon,
      accent: 'text-[#963626] bg-[#FBE4DF] dark:text-[#F2A694] dark:bg-[#40211D]',
    },
    {
      label: t('authority.kpiHigh'),
      value: kpis.high,
      icon: Flame,
      accent: 'text-[#9A4B16] bg-[#FCE9D8] dark:text-[#F3B583] dark:bg-[#3E2716]',
    },
    {
      label: t('authority.kpiMedium'),
      value: kpis.medium,
      icon: Clock,
      accent: 'text-[#7A5714] bg-[#FAF0CE] dark:text-[#F1D995] dark:bg-[#3A2F16]',
    },
    {
      label: t('authority.kpiLow'),
      value: kpis.low,
      icon: ShieldAlert,
      accent: 'text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]',
    },
    {
      label: t('authority.kpiOverdue'),
      value: kpis.overdue,
      icon: AlertTriangle,
      accent: 'text-[#963626] bg-[#FBE4DF] dark:text-[#E88D75] dark:bg-[#40211D]',
    },
    {
      label: t('authority.kpiRecentlyUpdated'),
      value: kpis.recentlyUpdated,
      icon: Activity,
      accent: 'text-[#3B4B85] bg-[#E6ECFA] dark:text-[#A9B6E8] dark:bg-[#232B47]',
    },
    {
      label: t('authority.kpiResolved'),
      value: kpis.resolved,
      icon: CheckCircle2,
      accent: 'text-[#1D5C48] bg-[#DCEFE4] dark:text-[#65CFC6] dark:bg-[#19382E]',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
            {t('dashboard.welcome', { name: displayName })}
          </h1>
          <p className="text-xs text-[#52615D] dark:text-[#CBD4CE] mt-0.5">
            {t('authority.portalSubtitle')}
          </p>
        </div>

        <Link
          to="/authority/issues"
          className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] w-fit shadow-xs"
        >
          <span>{t('authority.viewAllIssues')}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {!backendReady && (
        <div className="rounded-2xl border border-[#F1D995] dark:border-[#6E5824] bg-[#FAF0CE] dark:bg-[#3A2F16] px-4 py-3 text-xs font-medium text-[#7A5714] dark:text-[#F1D995]">
          {t('accounts.migrationNotice')}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {loading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-4 shadow-[0_1px_2px_rgba(48,61,58,0.04)] hover:border-[#CFC2A8] dark:hover:border-[#3E4D48] transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] truncate">
                    {card.label}
                  </span>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-xl shrink-0 ${card.accent}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <div className="font-mono-num mt-2 text-2xl font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                  {card.value}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Department Priority Queue */}
        <section className="lg:col-span-8 rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2D9C5] dark:border-[#2C3834] flex items-center justify-between">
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
                    className="block p-4 hover:bg-[#F7F2E6]/60 dark:hover:bg-[#242E2B] transition"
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

        {/* Department & City Scope Workload */}
        <section className="lg:col-span-4 rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4">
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
                  className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] p-3 space-y-1"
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
  );
}
