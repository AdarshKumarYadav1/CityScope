import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { AnalyticsCharts } from '../components/analytics/AnalyticsCharts';
import { CardGridSkeleton, ErrorBanner } from '../components/ui/States';

export function AnalyticsPage() {
  const { t } = useTranslation();
  const {
    issues,
    categories,
    departments,
    cities,
    activeCityId,
    priorityBackendReady,
    loading,
    error,
    refreshAll,
  } = useCityScopeData();

  const cityScopedIssues = useMemo(() => {
    if (activeCityId === 'all') return issues;
    return issues.filter((i) => i.city_id === activeCityId);
  }, [issues, activeCityId]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t('analytics.title')}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {t('analytics.subtitle')}
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {loading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <AnalyticsCharts
          issues={cityScopedIssues}
          categories={categories}
          departments={departments}
          cities={cities}
          allIssues={issues}
          priorityBackendReady={priorityBackendReady}
        />
      )}
    </div>
  );
}
