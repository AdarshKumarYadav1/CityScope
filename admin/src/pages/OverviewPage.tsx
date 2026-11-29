import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatDateTime, getLocalizedName } from '../lib/format';
import { compareByPriorityQueue } from '../lib/priority';
import { StatusBadge } from '../components/ui/Badges';
import { CardGridSkeleton, EmptyState, ErrorBanner } from '../components/ui/States';
import { LeafletIssueMap } from '../components/map/LeafletIssueMap';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import { OverviewHeader } from '../components/overview/OverviewHeader';
import { PrimaryMetrics } from '../components/overview/PrimaryMetrics';
import { PriorityDistribution } from '../components/overview/PriorityDistribution';
import { IssueCategoryAnalytics } from '../components/overview/IssueCategoryAnalytics';
import { StatusAnalytics } from '../components/overview/StatusAnalytics';
import { OperationalInsights } from '../components/overview/OperationalInsights';
import {
  OperationalTriageQueue,
  type TriageSortKey,
} from '../components/overview/OperationalTriageQueue';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../types/database';

const PAGE_SIZE = 8;

export function OverviewPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const { profile, session } = useAuth();
  const {
    cities,
    categories,
    departments,
    settingsMap,
    issues,
    statusHistory,
    profilesById,
    accounts,
    activeCityId,
    setActiveCityId,
    globalSearch,
    priorityBackendReady,
    loading,
    error,
    refreshAll,
  } = useCityScopeData();

  const [localSearch, setLocalSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [sortBy, setSortBy] = useState<TriageSortKey>('priority_desc');
  const [page, setPage] = useState(1);
  const [mapCategoryFilter, setMapCategoryFilter] = useState<string>('all');
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);

  const displayName = profile?.full_name || session?.user.email || t('common.admin');

  const categoriesById = useMemo(() => {
    const map: Record<string, CategoryRow> = {};
    for (const c of categories) map[c.id] = c;
    return map;
  }, [categories]);

  const departmentsById = useMemo(() => {
    const map: Record<string, DepartmentRow> = {};
    for (const d of departments) map[d.id] = d;
    return map;
  }, [departments]);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? null,
    [cities, activeCityId]
  );

  const activeCityLabel = activeCity
    ? getLocalizedName(activeCity, lang)
    : t('common.allCities');

  const cityScopedIssues = useMemo(() => {
    if (activeCityId === 'all') return issues;
    return issues.filter((i) => i.city_id === activeCityId);
  }, [issues, activeCityId]);

  const kpis = useMemo(() => {
    const total = cityScopedIssues.length;
    const pending = cityScopedIssues.filter((i) => i.status === 'reported').length;
    const verified = cityScopedIssues.filter((i) => i.status === 'verified').length;
    const assigned = cityScopedIssues.filter((i) => i.status === 'assigned').length;
    const inProgress = cityScopedIssues.filter((i) => i.status === 'in_progress').length;
    const resolved = cityScopedIssues.filter((i) => i.status === 'resolved').length;
    const rejected = cityScopedIssues.filter((i) => i.status === 'rejected').length;
    const highSeverityOpen = cityScopedIssues.filter(
      (i) => i.status !== 'resolved' && i.status !== 'rejected' && i.effective_severity >= 4
    ).length;
    const critical = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'critical').length
      : null;
    const highPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'high').length
      : null;
    const mediumPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'medium').length
      : null;
    const lowPriority = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.priority_level === 'low').length
      : null;
    const overdueCount = priorityBackendReady
      ? cityScopedIssues.filter((i) => i.is_overdue).length
      : null;

    const citizenCount = accounts.filter((a) => a.role === 'citizen').length;
    const authorityCount = accounts.filter((a) => a.role === 'authority').length;

    return {
      total,
      pending,
      verified,
      assigned,
      inProgress,
      resolved,
      rejected,
      highSeverityOpen,
      critical,
      highPriority,
      mediumPriority,
      lowPriority,
      overdueCount,
      citizenCount,
      authorityCount,
    };
  }, [cityScopedIssues, accounts, priorityBackendReady]);

  const filteredQueue = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    const list = cityScopedIssues.filter((issue) => {
      if (categoryFilter !== 'all' && issue.category_id !== categoryFilter) return false;
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && issue.priority_level !== priorityFilter) return false;
      if (q) {
        const hay = [
          issue.id,
          issue.title,
          issue.locality ?? '',
          issue.location_name ?? '',
          getLocalizedName(categoriesById[issue.category_id], lang),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'priority_desc') {
        return compareByPriorityQueue(a, b);
      }
      if (sortBy === 'reports_desc') {
        return b.report_count - a.report_count || b.total_people_affected - a.total_people_affected;
      }
      if (sortBy === 'affected_desc') {
        return b.total_people_affected - a.total_people_affected || b.report_count - a.report_count;
      }
      if (sortBy === 'severity_desc') {
        return b.effective_severity - a.effective_severity || b.report_count - a.report_count;
      }
      if (sortBy === 'oldest_first') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return sorted;
  }, [
    cityScopedIssues,
    localSearch,
    globalSearch,
    categoryFilter,
    statusFilter,
    priorityFilter,
    sortBy,
    categoriesById,
    lang,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredQueue.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedQueue = filteredQueue.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const mapIssues = useMemo(() => {
    return cityScopedIssues.filter((i) => {
      if (i.status === 'resolved' || i.status === 'rejected') return false;
      if (mapCategoryFilter !== 'all' && i.category_id !== mapCategoryFilter) return false;
      return true;
    });
  }, [cityScopedIssues, mapCategoryFilter]);

  const tileUrl =
    typeof settingsMap.map_tile_url?.value === 'string'
      ? settingsMap.map_tile_url.value
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const tileAttribution =
    typeof settingsMap.map_tile_attribution?.value === 'string'
      ? settingsMap.map_tile_attribution.value
      : '© OpenStreetMap contributors';

  const recentActivity = useMemo(() => {
    const issueMap = new Map<string, EnrichedIssue>();
    for (const i of cityScopedIssues) issueMap.set(i.id, i);

    if (statusHistory.length > 0) {
      return statusHistory
        .filter((h) => issueMap.has(h.issue_id))
        .slice(0, 8)
        .map((h) => {
          const issue = issueMap.get(h.issue_id)!;
          const actor = profilesById[h.changed_by]?.full_name ?? null;
          return {
            id: h.id,
            issue,
            toStatus: h.to_status as IssueStatus,
            fromStatus: h.from_status,
            actor,
            timestamp: h.created_at,
          };
        });
    }

    return cityScopedIssues.slice(0, 6).map((issue) => ({
      id: `issue-${issue.id}`,
      issue,
      toStatus: issue.status,
      fromStatus: null,
      actor: profilesById[issue.created_by]?.full_name ?? null,
      timestamp: issue.created_at,
    }));
  }, [cityScopedIssues, statusHistory, profilesById]);

  const departmentStats = useMemo(() => {
    return departments.map((dept) => {
      const deptIssues = cityScopedIssues.filter((i) => i.department_id === dept.id);
      const open = deptIssues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected').length;
      const resolved = deptIssues.filter((i) => i.status === 'resolved').length;
      return { dept, total: deptIssues.length, open, resolved };
    });
  }, [departments, cityScopedIssues]);

  const cityStats = useMemo(() => {
    return cities
      .filter((c) => c.is_active)
      .map((city) => {
        const cIssues = issues.filter((i) => i.city_id === city.id);
        const open = cIssues.filter((i) => i.status !== 'resolved' && i.status !== 'rejected').length;
        return { city, total: cIssues.length, open };
      });
  }, [cities, issues]);

  // Keep selected issue synced when data refreshes
  const activeDrawerIssue = useMemo(
    () => (selectedIssue ? issues.find((i) => i.id === selectedIssue.id) ?? selectedIssue : null),
    [issues, selectedIssue]
  );

  return (
    <div className="space-y-6">
      {/* Section A: Overview Header */}
      <OverviewHeader
        displayName={displayName}
        activeCityLabel={activeCityLabel}
        lang={lang}
      />

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {/* Section B: Primary KPI Hierarchy */}
      {loading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <PrimaryMetrics
          kpis={kpis}
          assignedCount={kpis.assigned}
          rejectedCount={kpis.rejected}
        />
      )}

      {/* Section C: Priority Distribution */}
      {!loading && priorityBackendReady && (
        <PriorityDistribution
          critical={kpis.critical ?? 0}
          high={kpis.highPriority ?? 0}
          medium={kpis.mediumPriority ?? 0}
          low={kpis.lowPriority ?? 0}
          overdue={kpis.overdueCount ?? 0}
          activePriorityFilter={priorityFilter}
          onSelectPriority={(level) => {
            setPriorityFilter(level);
            setPage(1);
          }}
        />
      )}

      {/* Section D: Two-Column Civic Issue Analytics */}
      {!loading && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-6">
            <IssueCategoryAnalytics
              issues={cityScopedIssues}
              categories={categories}
              lang={lang}
              onSelectCategory={(catId) => {
                setCategoryFilter((prev) => (prev === catId ? 'all' : catId));
                setPage(1);
              }}
            />
          </div>
          <div className="xl:col-span-6">
            <StatusAnalytics
              issues={cityScopedIssues}
              onSelectStatus={(status) => {
                setStatusFilter((prev) => (prev === status ? 'all' : status));
                setPage(1);
              }}
            />
          </div>
        </div>
      )}

      {/* Section E: Priority & Operational Insights */}
      {!loading && (
        <OperationalInsights
          issues={cityScopedIssues}
          categoriesById={categoriesById}
          lang={lang}
          pendingCount={kpis.pending}
          overdueCount={kpis.overdueCount}
          highSeverityOpenCount={kpis.highSeverityOpen}
          onSelectIssue={(issue) => setSelectedIssue(issue)}
          onQuickFilterReported={() => {
            setStatusFilter((prev) => (prev === 'reported' ? 'all' : 'reported'));
            setPage(1);
          }}
          onQuickFilterLocality={(loc) => {
            setLocalSearch((prev) => (prev === loc ? '' : loc));
            setPage(1);
          }}
        />
      )}

      {/* Section F: Operational Triage Queue */}
      <OperationalTriageQueue
        loading={loading}
        paginatedQueue={paginatedQueue}
        totalFilteredCount={filteredQueue.length}
        pageSize={PAGE_SIZE}
        safePage={safePage}
        totalPages={totalPages}
        localSearch={localSearch}
        categoryFilter={categoryFilter}
        statusFilter={statusFilter}
        priorityFilter={priorityFilter}
        sortBy={sortBy}
        categories={categories}
        categoriesById={categoriesById}
        departmentsById={departmentsById}
        lang={lang}
        onSearchChange={(val) => {
          setLocalSearch(val);
          setPage(1);
        }}
        onCategoryFilterChange={(val) => {
          setCategoryFilter(val);
          setPage(1);
        }}
        onStatusFilterChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        onPriorityFilterChange={(val) => {
          setPriorityFilter(val);
          setPage(1);
        }}
        onSortByChange={setSortBy}
        onPageChange={setPage}
        onSelectIssue={(issue) => setSelectedIssue(issue)}
      />

      {/* Geographic Intelligence Preview + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 space-y-3 flex flex-col">
          <div className="rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-[0_1px_3px_rgba(48,61,58,0.04)]">
            <div>
              <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                {t('dashboard.mapPreview.title')}
              </h3>
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">
                {t('dashboard.mapPreview.subtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeCityId}
                onChange={(e) => setActiveCityId(e.target.value)}
                aria-label={t('topbar.cityLabel')}
                className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8]/90 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
              >
                <option value="all">{t('common.allCities')}</option>
                {cities
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedName(c, lang)}
                    </option>
                  ))}
              </select>

              <select
                value={mapCategoryFilter}
                onChange={(e) => setMapCategoryFilter(e.target.value)}
                aria-label={t('common.allCategories')}
                className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8]/90 dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3] focus:border-[#286D67] focus:outline-none"
              >
                <option value="all">{t('common.allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedName(c, lang)}
                  </option>
                ))}
              </select>

              <Link
                to="/admin/map"
                className="cs-comic-btn inline-flex h-8 items-center gap-1 rounded-xl bg-[#286D67] px-3 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752]"
              >
                <span>{t('dashboard.mapPreview.openFullMap')}</span>
              </Link>
            </div>
          </div>

          <LeafletIssueMap
            issues={mapIssues}
            categoriesById={categoriesById}
            activeCity={activeCity}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            onSelectIssue={(issue) => setSelectedIssue(issue)}
            heightClassName="h-[340px]"
          />

          <div className="rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52615D] dark:text-[#97A6A0]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
              {t('map.visibleMarkers', {
                count: mapIssues.filter((i) => i.latitude !== null && i.longitude !== null).length,
              })}
            </span>
            <span className="text-[#6E7D78] dark:text-[#97A6A0]">
              {t('dashboard.mapPreview.heatmapNotice')}
            </span>
          </div>
        </section>

        <section className="xl:col-span-5 rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 flex flex-col shadow-[0_1px_3px_rgba(48,61,58,0.04)]">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                {t('dashboard.activity.title')}
              </h3>
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">
                {t('dashboard.activity.subtitle')}
              </p>
            </div>
            <Activity className="h-4 w-4 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState title={t('dashboard.activity.empty')} />
          ) : (
            <ol className="space-y-2.5 flex-1 overflow-y-auto">
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/65 dark:bg-[#242E2B]/80 p-3 hover:border-[#CFC2A8] dark:hover:border-[#3E4D48] transition"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedIssue(item.issue)}
                      className="text-left text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:text-[#286D67] dark:hover:text-[#65CFC6] truncate block max-w-full cursor-pointer"
                    >
                      {item.issue.title}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#52615D] dark:text-[#97A6A0]">
                      <StatusBadge status={item.toStatus} />
                      {item.actor && <span>• {item.actor}</span>}
                    </div>
                  </div>
                  <span className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0] whitespace-nowrap shrink-0">
                    {formatDateTime(item.timestamp, lang)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Department & City Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 shadow-[0_1px_3px_rgba(48,61,58,0.04)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('dashboard.departmentBreakdown')}
            </h3>
            <Link
              to="/admin/accounts"
              className="text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:underline"
            >
              {t('nav.accounts')}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {departmentStats.map(({ dept, total, open, resolved }) => (
              <div
                key={dept.id}
                className="rounded-2xl border border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                  {getLocalizedName(dept, lang)}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE] shrink-0">
                  {open}/{total} ({resolved}✓)
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-5 shadow-[0_1px_3px_rgba(48,61,58,0.04)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {t('dashboard.cityBreakdown')}
            </h3>
            <Link
              to="/admin/settings"
              className="text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:underline"
            >
              {t('nav.settings')}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {cityStats.map(({ city, total, open }) => (
              <button
                key={city.id}
                type="button"
                onClick={() => setActiveCityId(city.id)}
                className={`text-left rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer ${activeCityId === city.id
                  ? 'border-[#286D67] bg-[#DCEFE4]/60 dark:border-[#65CFC6] dark:bg-[#19382E]'
                  : 'border-[#EFE7D6] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] hover:border-[#CFC2A8]'
                  }`}
              >
                <span className="text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] truncate">
                  {getLocalizedName(city, lang)}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE] shrink-0">
                  {open} open / {total}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <IssueDetailDrawer issue={activeDrawerIssue} onClose={() => setSelectedIssue(null)} />
    </div>
  );
}
