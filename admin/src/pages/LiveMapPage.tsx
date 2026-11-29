import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Flame, Layers, Lock, MapPin, Users } from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { BACKEND_CAPABILITIES } from '../lib/capabilities';
import { formatDateShort, getLocalizedName } from '../lib/format';
import { LeafletIssueMap } from '../components/map/LeafletIssueMap';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import { SeverityMeter, StatusBadge } from '../components/ui/Badges';
import { ErrorBanner } from '../components/ui/States';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
} from '../types/database';

const LEGEND_STATUSES: Array<{ status: IssueStatus; dotClass: string }> = [
  { status: 'reported', dotClass: 'bg-[#6E7D78]' },
  { status: 'verified', dotClass: 'bg-[#6478BD]' },
  { status: 'assigned', dotClass: 'bg-[#7952A6]' },
  { status: 'in_progress', dotClass: 'bg-[#D4A73C]' },
  { status: 'resolved', dotClass: 'bg-[#286D67]' },
  { status: 'rejected', dotClass: 'bg-[#E88D75]' },
];

export function LiveMapPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    cities,
    categories,
    departments,
    settingsMap,
    issues,
    activeCityId,
    setActiveCityId,
    error,
    refreshAll,
  } = useCityScopeData();

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);
  const [inspectIssue, setInspectIssue] = useState<EnrichedIssue | null>(null);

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

  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      if (activeCityId !== 'all' && issue.city_id !== activeCityId) return false;
      if (categoryFilter !== 'all' && issue.category_id !== categoryFilter) return false;
      if (statusFilter === 'open') {
        if (issue.status === 'resolved' || issue.status === 'rejected') return false;
      } else if (statusFilter !== 'all' && issue.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [issues, activeCityId, categoryFilter, statusFilter]);

  const mappedCount = filteredIssues.filter(
    (i) => i.latitude !== null && i.longitude !== null
  ).length;
  const unmappedCount = filteredIssues.length - mappedCount;

  const tileUrl =
    typeof settingsMap.map_tile_url?.value === 'string'
      ? settingsMap.map_tile_url.value
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const tileAttribution =
    typeof settingsMap.map_tile_attribution?.value === 'string'
      ? settingsMap.map_tile_attribution.value
      : '© OpenStreetMap contributors';

  const activeInspectIssue = useMemo(
    () => (inspectIssue ? issues.find((i) => i.id === inspectIssue.id) ?? inspectIssue : null),
    [issues, inspectIssue]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('map.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('map.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeCityId}
            onChange={(e) => setActiveCityId(e.target.value)}
            aria-label={t('topbar.cityLabel')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#286D67] focus:outline-none"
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label={t('common.allCategories')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
          >
            <option value="all">{t('common.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {getLocalizedName(c, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t('common.allStatuses')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#286D67] focus:outline-none"
          >
            <option value="open">
              {t('common.allStatuses')} ({t('analytics.openBacklog')})
            </option>
            <option value="all">{t('common.allStatuses')}</option>
            {(['reported', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected'] as IssueStatus[]).map(
              (st) => (
                <option key={st} value={st}>
                  {t(`status.${st}`)}
                </option>
              )
            )}
          </select>

          {/* Guarded Heatmap & Hotspot toggles (Phase 6 RPC pending) */}
          <button
            type="button"
            disabled={!BACKEND_CAPABILITIES.heatmapRpc}
            title={t('map.heatmapUnavailableNote')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 opacity-70 cursor-not-allowed"
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('map.heatmapToggle')}</span>
            <Lock className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!BACKEND_CAPABILITIES.heatmapRpc}
            title={t('map.heatmapUnavailableNote')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 opacity-70 cursor-not-allowed"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('map.hotspotsToggle')}</span>
            <Lock className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {!BACKEND_CAPABILITIES.heatmapRpc && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>{t('map.heatmapUnavailableNote')}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {t('map.unavailableBadge')}
          </span>
        </div>
      )}

      {/* Map + Selected Issue Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 xl:col-span-9 rounded-xl border border-slate-200 bg-white p-3 space-y-3">
          <LeafletIssueMap
            issues={filteredIssues}
            categoriesById={categoriesById}
            activeCity={activeCity}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            selectedIssueId={selectedIssue?.id ?? null}
            onSelectIssue={(issue) => setSelectedIssue(issue)}
            heightClassName="h-[520px] xl:h-[600px]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-700">{t('map.legendTitle')}:</span>
              {LEGEND_STATUSES.map((item) => (
                <span key={item.status} className="inline-flex items-center gap-1.5 text-[11px]">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
                  <span>{t(`status.${item.status}`)}</span>
                </span>
              ))}
            </div>
            <div className="font-mono-num text-[11px] text-slate-500">
              {t('map.visibleMarkers', { count: mappedCount })}
              {unmappedCount > 0 ? ` • ${t('map.noCoords', { count: unmappedCount })}` : ''}
            </div>
          </div>
        </div>

        {/* Selected Issue Info Side Panel */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between">
          {selectedIssue ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('map.selectedIssue')}
                </span>
                <StatusBadge status={selectedIssue.status} />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                  {selectedIssue.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {getLocalizedName(categoriesById[selectedIssue.category_id], lang)}
                </p>
              </div>

              <div className="space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#286D67] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-medium text-slate-800">
                      {selectedIssue.location_name ||
                        selectedIssue.locality ||
                        t('common.unspecified')}
                    </div>
                    {selectedIssue.latitude !== null && selectedIssue.longitude !== null && (
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {selectedIssue.latitude.toFixed(5)}, {selectedIssue.longitude.toFixed(5)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                  <span className="text-slate-500">{t('dashboard.priorityQueue.columns.reports')}</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {selectedIssue.report_count}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('dashboard.priorityQueue.columns.affected')}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {selectedIssue.total_people_affected}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{t('dashboard.priorityQueue.columns.severity')}</span>
                  <SeverityMeter value={selectedIssue.effective_severity} />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{t('dashboard.priorityQueue.columns.department')}</span>
                  <span className="font-medium text-slate-800 truncate max-w-[140px]">
                    {selectedIssue.department_id
                      ? getLocalizedName(departmentsById[selectedIssue.department_id], lang)
                      : t('common.unassigned')}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{t('issues.detail.reportedAt')}</span>
                  <span className="text-slate-700">
                    {formatDateShort(selectedIssue.created_at, lang)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInspectIssue(selectedIssue)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#286D67] px-3 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] transition cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('common.viewDetails')}</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                {t('map.selectPrompt')}
              </p>
              {activeCity && (
                <p className="mt-2 text-[11px] font-medium text-[#286D67]">
                  {t('map.cityCenter', { city: getLocalizedName(activeCity, lang) })}
                </p>
              )}
            </div>
          )}
        </aside>
      </div>

      <IssueDetailDrawer issue={activeInspectIssue} onClose={() => setInspectIssue(null)} />
    </div>
  );
}
