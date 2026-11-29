import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  FilterX,
  Flame,
  Layers,
  Loader2,
  MapPin,
  Radar,
  Users,
  X,
} from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { BACKEND_CAPABILITIES } from '../lib/capabilities';
import { formatDateShort, getLocalizedName } from '../lib/format';
import { haversineDistanceMeters } from '../lib/geo';
import { isRpcMissingError } from '../lib/rpcHelpers';
import { supabase } from '../lib/supabase';
import { LeafletIssueMap } from '../components/map/LeafletIssueMap';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../components/ui/Badges';
import { EmptyState, ErrorBanner } from '../components/ui/States';
import type {
  CategoryRow,
  DepartmentRow,
  EnrichedIssue,
  HeatmapPoint,
  HotspotCluster,
  IssueStatus,
  LanguageCode,
  MapVisualizationMode,
  PriorityLevel,
} from '../types/database';

const LEGEND_STATUSES: Array<{ status: IssueStatus; dotClass: string }> = [
  { status: 'reported', dotClass: 'bg-[#6E7D78]' },
  { status: 'verified', dotClass: 'bg-[#6478BD]' },
  { status: 'assigned', dotClass: 'bg-[#7952A6]' },
  { status: 'in_progress', dotClass: 'bg-[#D4A73C]' },
  { status: 'resolved', dotClass: 'bg-[#286D67]' },
  { status: 'rejected', dotClass: 'bg-[#E88D75]' },
];

const OPEN_STATUSES: IssueStatus[] = ['reported', 'verified', 'assigned', 'in_progress'];

function toPriorityLevel(value: string | null | undefined): PriorityLevel | null {
  if (value === 'critical' || value === 'high' || value === 'medium' || value === 'low') {
    return value;
  }
  return null;
}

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
  const [mode, setMode] = useState<MapVisualizationMode>('both');
  const [overlayMarkers, setOverlayMarkers] = useState(false);

  const [heatmapPoints, setHeatmapPoints] = useState<HeatmapPoint[]>([]);
  const [hotspots, setHotspots] = useState<HotspotCluster[]>([]);
  const [spatialLoading, setSpatialLoading] = useState(false);
  const [spatialError, setSpatialError] = useState<string | null>(null);
  const [rpcMissingFromServer, setRpcMissingFromServer] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const rpcMissing = !BACKEND_CAPABILITIES.heatmapRpc || rpcMissingFromServer;

  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotCluster | null>(null);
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

  const hotspotClusterSettings = useMemo(() => {
    const raw = settingsMap.hotspot_cluster?.value;
    const distance =
      raw && typeof raw === 'object' && typeof (raw as { distance_meters?: unknown }).distance_meters === 'number'
        ? (raw as { distance_meters: number }).distance_meters
        : 300;
    const minPoints =
      raw && typeof raw === 'object' && typeof (raw as { min_points?: unknown }).min_points === 'number'
        ? (raw as { min_points: number }).min_points
        : 3;
    return { distanceMeters: distance, minPoints };
  }, [settingsMap]);

  const rpcStatuses = useMemo<IssueStatus[] | null>(() => {
    if (statusFilter === 'all') return null;
    if (statusFilter === 'open') return OPEN_STATUSES;
    return [statusFilter as IssueStatus];
  }, [statusFilter]);

  // Fetch database-driven heatmap and DBSCAN hotspot clusters
  useEffect(() => {
    if (!BACKEND_CAPABILITIES.heatmapRpc) {
      return;
    }

    let cancelled = false;

    const params = {
      p_city_id: activeCityId === 'all' ? null : activeCityId,
      p_category_id: categoryFilter === 'all' ? null : categoryFilter,
      p_statuses: rpcStatuses,
    };

    const run = async () => {
      setSpatialLoading(true);
      setSpatialError(null);
      setRpcMissingFromServer(false);
      try {
        const [heatRes, hotspotRes] = await Promise.all([
          supabase.rpc('get_heatmap', params),
          supabase.rpc('get_hotspots', params),
        ]);
        if (cancelled) return;

        const err = heatRes.error ?? hotspotRes.error;
        if (err) {
          if (isRpcMissingError(err)) {
            setRpcMissingFromServer(true);
            setSpatialError(null);
          } else {
            setSpatialError(err.message);
          }
          setHeatmapPoints([]);
          setHotspots([]);
          return;
        }

        const nextHeatmap = ((heatRes.data ?? []) as HeatmapPoint[]).map((pt) => ({
          ...pt,
          latitude: Number(pt.latitude),
          longitude: Number(pt.longitude),
          weight: Number(pt.weight),
          issue_count: Number(pt.issue_count),
          report_count: Number(pt.report_count),
          avg_priority_score: Number(pt.avg_priority_score),
        }));

        const nextHotspots = ((hotspotRes.data ?? []) as HotspotCluster[]).map((hs) => ({
          ...hs,
          cluster_id: Number(hs.cluster_id),
          centroid_latitude: Number(hs.centroid_latitude),
          centroid_longitude: Number(hs.centroid_longitude),
          issue_count: Number(hs.issue_count),
          total_reports: Number(hs.total_reports),
          total_supporters: Number(hs.total_supporters),
          total_people_affected: Number(hs.total_people_affected),
          avg_priority_score: Number(hs.avg_priority_score),
          max_priority_score: Number(hs.max_priority_score),
          radius_meters: Number(hs.radius_meters),
        }));

        setHeatmapPoints(nextHeatmap);
        setHotspots(nextHotspots);
        setSelectedHotspot((prev) =>
          prev
            ? nextHotspots.find((h) => h.cluster_id === prev.cluster_id && h.city_id === prev.city_id) ?? null
            : null
        );
      } catch (caught: unknown) {
        if (cancelled) return;
        const msg = caught instanceof Error ? caught.message : t('common.errorGeneric');
        setSpatialError(msg);
        setHeatmapPoints([]);
        setHotspots([]);
      } finally {
        if (!cancelled) setSpatialLoading(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [activeCityId, categoryFilter, rpcStatuses, reloadNonce, t]);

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

  const mappedCount = useMemo(
    () => filteredIssues.filter((i) => i.latitude !== null && i.longitude !== null).length,
    [filteredIssues]
  );
  const unmappedCount = filteredIssues.length - mappedCount;

  const showHeatmap = !rpcMissing && (mode === 'heatmap' || mode === 'both');
  const showHotspots = !rpcMissing && (mode === 'hotspots' || mode === 'both');
  const showMarkers = rpcMissing || mode === 'markers' || overlayMarkers;

  const handleModeChange = useCallback((nextMode: MapVisualizationMode) => {
    setMode(nextMode);
    if (nextMode === 'markers') {
      setOverlayMarkers(true);
    }
  }, []);

  const handleClearFilters = useCallback(() => {
    setCategoryFilter('all');
    setStatusFilter('open');
    setMode('both');
    setOverlayMarkers(false);
    setSelectedHotspot(null);
    setSelectedIssue(null);
  }, []);

  const hasCustomFilters =
    categoryFilter !== 'all' || statusFilter !== 'open' || mode !== 'both' || overlayMarkers;

  const matchingClusterIssues = useMemo(() => {
    if (!selectedHotspot) return [];
    const maxDist = Math.max(hotspotClusterSettings.distanceMeters, selectedHotspot.radius_meters) + 75;
    return filteredIssues
      .filter((issue) => {
        if (issue.latitude === null || issue.longitude === null) return false;
        if (selectedHotspot.city_id && issue.city_id !== selectedHotspot.city_id) return false;
        return (
          haversineDistanceMeters(
            selectedHotspot.centroid_latitude,
            selectedHotspot.centroid_longitude,
            issue.latitude,
            issue.longitude
          ) <= maxDist
        );
      })
      .sort((a, b) => (b.priority_score ?? -1) - (a.priority_score ?? -1));
  }, [selectedHotspot, filteredIssues, hotspotClusterSettings.distanceMeters]);

  const hotspotIssueManagementUrl = useMemo(() => {
    if (!selectedHotspot) return '/admin/issues';
    const params = new URLSearchParams();
    if (selectedHotspot.dominant_category_id) {
      params.set('category', selectedHotspot.dominant_category_id);
    }
    if (selectedHotspot.locality) {
      params.set('locality', selectedHotspot.locality);
    }
    if (statusFilter !== 'all' && statusFilter !== 'open') {
      params.set('status', statusFilter);
    }
    const qs = params.toString();
    return qs ? `/admin/issues?${qs}` : '/admin/issues';
  }, [selectedHotspot, statusFilter]);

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

  const isEmptyResult =
    !spatialLoading &&
    !spatialError &&
    filteredIssues.length === 0 &&
    heatmapPoints.length === 0 &&
    hotspots.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-[#F4EFE4]">
            {t('map.title')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#97A6A0] mt-0.5">{t('map.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeCityId}
            onChange={(e) => {
              setActiveCityId(e.target.value);
              setSelectedHotspot(null);
              setSelectedIssue(null);
            }}
            aria-label={t('topbar.cityLabel')}
            className="h-9 rounded-lg border border-slate-200 dark:border-[#2C3834] bg-white dark:bg-[#1B2321] px-2.5 text-xs font-medium text-slate-800 dark:text-[#F4EFE4] focus:border-[#286D67] focus:outline-none"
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
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setSelectedHotspot(null);
            }}
            aria-label={t('common.allCategories')}
            className="h-9 rounded-lg border border-slate-200 dark:border-[#2C3834] bg-white dark:bg-[#1B2321] px-2.5 text-xs text-slate-700 dark:text-[#E2DCD0] focus:border-[#286D67] focus:outline-none"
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
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setSelectedHotspot(null);
            }}
            aria-label={t('common.allStatuses')}
            className="h-9 rounded-lg border border-slate-200 dark:border-[#2C3834] bg-white dark:bg-[#1B2321] px-2.5 text-xs text-slate-700 dark:text-[#E2DCD0] focus:border-[#286D67] focus:outline-none"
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

          {/* Visualization Mode Switcher */}
          <div
            role="group"
            aria-label={t('map.modes.label')}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 dark:border-[#2C3834] bg-slate-50 dark:bg-[#141B19] p-0.5"
          >
            {(
              [
                { id: 'both', label: t('map.modes.both'), icon: Layers },
                { id: 'heatmap', label: t('map.modes.heatmap'), icon: Flame },
                { id: 'hotspots', label: t('map.modes.hotspots'), icon: Radar },
                { id: 'markers', label: t('map.modes.markers'), icon: MapPin },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={rpcMissing && opt.id !== 'markers'}
                  aria-pressed={active}
                  onClick={() => handleModeChange(opt.id)}
                  className={`cs-comic-btn-sm inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#286D67] text-[#FFFDF8] shadow-xs'
                      : 'text-slate-600 dark:text-[#97A6A0] hover:text-slate-900 dark:hover:text-[#F4EFE4]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Pin overlay toggle when viewing heatmap or hotspots */}
          {mode !== 'markers' && !rpcMissing && (
            <button
              type="button"
              aria-pressed={overlayMarkers}
              onClick={() => setOverlayMarkers((prev) => !prev)}
              className={`cs-comic-btn inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium cursor-pointer ${
                overlayMarkers
                  ? 'border-[#286D67] bg-[#DCEFE4]/70 text-[#1D5C48] dark:bg-[#19382E] dark:text-[#65CFC6]'
                  : 'border-slate-200 dark:border-[#2C3834] bg-white dark:bg-[#1B2321] text-slate-600 dark:text-[#97A6A0] hover:bg-slate-50 dark:hover:bg-[#242E2B]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('map.markersToggle')}</span>
            </button>
          )}

          {hasCustomFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="cs-comic-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#2C3834] bg-white dark:bg-[#1B2321] px-2.5 text-xs font-medium text-slate-700 dark:text-[#E2DCD0] hover:bg-slate-50 dark:hover:bg-[#242E2B] cursor-pointer"
            >
              <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('common.clearFilters')}</span>
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {spatialError && (
        <ErrorBanner
          message={spatialError}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      )}

      {rpcMissing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-[#6E5824] bg-amber-50/70 dark:bg-[#3A2F16]/40 px-4 py-2.5 text-xs text-amber-900 dark:text-[#F1D995]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('map.rpcMissingError')}</span>
          </div>
          <span className="rounded-md bg-amber-100 dark:bg-[#242E2B] px-2 py-0.5 text-[11px] font-medium">
            {t('map.unavailableBadge')}
          </span>
        </div>
      )}

      {/* Map + Selected Hotspot / Issue Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 xl:col-span-9 space-y-3">
          <div className="relative">
            {spatialLoading && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-3 right-3 z-[400] inline-flex items-center gap-1.5 rounded-lg border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8]/95 dark:bg-[#1B2321]/95 px-3 py-1.5 text-xs font-medium text-[#303D3A] dark:text-[#F4EFE4] shadow-sm"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#286D67]" aria-hidden="true" />
                <span>{t('map.spatialLoading')}</span>
              </div>
            )}

            <LeafletIssueMap
              issues={filteredIssues}
              categoriesById={categoriesById}
              activeCity={activeCity}
              tileUrl={tileUrl}
              tileAttribution={tileAttribution}
              selectedIssueId={selectedIssue?.id ?? null}
              onSelectIssue={(issue) => {
                setSelectedHotspot(null);
                setSelectedIssue(issue);
              }}
              showMarkers={showMarkers}
              showHeatmap={showHeatmap}
              showHotspots={showHotspots}
              heatmapPoints={heatmapPoints}
              hotspots={hotspots}
              hotspotClusterDistanceMeters={hotspotClusterSettings.distanceMeters}
              selectedClusterId={selectedHotspot?.cluster_id ?? null}
              onSelectHotspot={(hotspot) => {
                setSelectedIssue(null);
                setSelectedHotspot(hotspot);
              }}
              heightClassName="h-[520px] xl:h-[600px]"
            />
          </div>

          {isEmptyResult && (
            <EmptyState
              title={t('map.spatialEmptyTitle')}
              description={t('map.spatialEmptyBody')}
              icon={<Radar className="h-5 w-5" aria-hidden="true" />}
              action={
                hasCustomFilters ? (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#2C3834] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#E2DCD0] hover:bg-slate-50 dark:hover:bg-[#242E2B] cursor-pointer"
                  >
                    <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('common.clearFilters')}</span>
                  </button>
                ) : undefined
              }
            />
          )}

          {/* Legend & Spatial Counts */}
          <div className="rounded-2xl border border-[#E2D9C5]/85 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-[#97A6A0]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="font-semibold text-slate-700 dark:text-[#E2DCD0]">
                {t('map.legendTitle')}:
              </span>

              {showHeatmap && (
                <span className="inline-flex items-center gap-1.5 text-[11px]">
                  <span>{t('map.heatLegendLow')}</span>
                  <span
                    className="h-2.5 w-20 rounded-full bg-gradient-to-r from-[#286D67] via-[#D4A73C] to-[#C2412D]"
                    aria-hidden="true"
                  />
                  <span>{t('map.heatLegendHigh')}</span>
                </span>
              )}

              {showHotspots && (
                <span className="inline-flex items-center gap-1.5 text-[11px]">
                  <span
                    className="h-3 w-3 rounded-full border-2 border-dashed border-[#963626] bg-[#963626]/20"
                    aria-hidden="true"
                  />
                  <span>
                    {t('map.hotspotLegend', {
                      minPoints: hotspotClusterSettings.minPoints,
                      distance: hotspotClusterSettings.distanceMeters,
                    })}
                  </span>
                </span>
              )}

              {showMarkers &&
                LEGEND_STATUSES.map((item) => (
                  <span key={item.status} className="inline-flex items-center gap-1.5 text-[11px]">
                    <span className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
                    <span>{t(`status.${item.status}`)}</span>
                  </span>
                ))}
            </div>

            <div className="font-mono-num text-[11px] text-slate-500 dark:text-[#97A6A0] flex flex-wrap items-center gap-2">
              {showHeatmap && (
                <span>{t('map.heatmapPointsCount', { count: heatmapPoints.length })}</span>
              )}
              {showHotspots && (
                <span>
                  {showHeatmap ? '• ' : ''}
                  {t('map.hotspotsCount', { count: hotspots.length })}
                </span>
              )}
              {showMarkers && (
                <span>
                  {showHeatmap || showHotspots ? '• ' : ''}
                  {t('map.visibleMarkers', { count: mappedCount })}
                </span>
              )}
              {unmappedCount > 0 && <span>• {t('map.noCoords', { count: unmappedCount })}</span>}
            </div>
          </div>

          {/* Detected Hotspots Interactive Strip */}
          {showHotspots && !rpcMissing && (
            <div className="rounded-2xl border border-[#E2D9C5]/85 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-[#F4EFE4]">
                  {t('map.topHotspotsTitle', { count: hotspots.length })}
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-[#97A6A0]">
                  {t('map.topHotspotsHint')}
                </span>
              </div>

              {hotspots.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#97A6A0]">
                  {t('map.noHotspotsDetected', {
                    minPoints: hotspotClusterSettings.minPoints,
                    distance: hotspotClusterSettings.distanceMeters,
                  })}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {hotspots.slice(0, 6).map((hotspot) => {
                    const isActive =
                      selectedHotspot?.cluster_id === hotspot.cluster_id &&
                      selectedHotspot?.city_id === hotspot.city_id;
                    const catName = getLocalizedName(
                      categoriesById[hotspot.dominant_category_id],
                      lang
                    );
                    const locLabel = hotspot.locality || t('common.unspecified');
                    return (
                      <button
                        key={`${hotspot.city_id}-${hotspot.cluster_id}`}
                        type="button"
                        onClick={() => {
                          setSelectedIssue(null);
                          setSelectedHotspot(hotspot);
                        }}
                        className={`text-left rounded-xl border p-2.5 transition cursor-pointer ${
                          isActive
                            ? 'border-[#286D67] bg-[#DCEFE4]/40 dark:bg-[#19382E]/60'
                            : 'border-slate-200 dark:border-[#2C3834] bg-slate-50/70 dark:bg-[#141B19] hover:border-[#286D67]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#F4EFE4] truncate">
                            {locLabel}
                          </span>
                          <PriorityBadge
                            level={toPriorityLevel(hotspot.max_priority_level)}
                            score={hotspot.max_priority_score}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#97A6A0]">
                          <span className="truncate">{catName}</span>
                          <span className="font-mono-num shrink-0 font-semibold text-slate-800 dark:text-[#E2DCD0]">
                            {hotspot.issue_count} {t('map.hotspotIssuesLabel')} •{' '}
                            {hotspot.total_reports} {t('map.hotspotReportsLabel')}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Hotspot or Issue Inspector Side Panel */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-[#E2D9C5]/85 dark:border-[#2C3834] bg-[#FFFDF8]/72 dark:bg-[#1B2321]/75 backdrop-blur-xl p-4 flex flex-col justify-between">
          {selectedHotspot ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#963626] dark:text-[#F2A694]">
                  {t('map.selectedHotspot', { id: selectedHotspot.cluster_id })}
                </span>
                <div className="flex items-center gap-1.5">
                  <PriorityBadge
                    level={toPriorityLevel(selectedHotspot.max_priority_level)}
                    score={selectedHotspot.max_priority_score}
                  />
                  <button
                    type="button"
                    aria-label={t('common.close')}
                    onClick={() => setSelectedHotspot(null)}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#242E2B] hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4EFE4] leading-snug">
                  {selectedHotspot.locality || t('common.unspecified')}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#97A6A0]">
                  {getLocalizedName(categoriesById[selectedHotspot.dominant_category_id], lang)}
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-100 dark:border-[#2C3834] bg-slate-50/70 dark:bg-[#141B19] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotIssuesLabel')}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedHotspot.issue_count}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotReportsLabel')}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedHotspot.total_reports}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotSupportersLabel')}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedHotspot.total_supporters}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#97A6A0]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('map.hotspotAffectedLabel')}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedHotspot.total_people_affected}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-[#2C3834]">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotDominantCategory')}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-[#E2DCD0] truncate max-w-[140px]">
                    {getLocalizedName(categoriesById[selectedHotspot.dominant_category_id], lang)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotLocality')}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-[#E2DCD0] truncate max-w-[140px]">
                    {selectedHotspot.locality || t('common.unspecified')}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotPriorityScore')}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {Math.round(selectedHotspot.max_priority_score ?? 0)} /{' '}
                    {Math.round(selectedHotspot.avg_priority_score ?? 0)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotRadius')}
                  </span>
                  <span className="font-mono-num text-slate-700 dark:text-[#E2DCD0]">
                    {Math.round(selectedHotspot.radius_meters)} m
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#97A6A0]">
                  {t('map.hotspotMatchingIssues', { count: matchingClusterIssues.length })}
                </div>

                {matchingClusterIssues.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#97A6A0]">
                    {t('map.hotspotNoLocalMatch')}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {matchingClusterIssues.map((issue) => (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => setInspectIssue(issue)}
                        className="w-full text-left rounded-lg border border-slate-200 dark:border-[#2C3834] px-2.5 py-2 hover:border-[#286D67] transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-[#F4EFE4] truncate">
                            {issue.title}
                          </span>
                          <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#97A6A0]">
                          <StatusBadge status={issue.status} />
                          <span className="font-mono-num">
                            {issue.report_count} {t('map.hotspotReportsLabel')}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Link
                to={hotspotIssueManagementUrl}
                className="cs-comic-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#286D67] px-3 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752]"
              >
                <span>{t('map.openInIssueManagement')}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : selectedIssue ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('map.selectedIssue')}
                </span>
                <StatusBadge status={selectedIssue.status} />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4EFE4] leading-snug">
                  {selectedIssue.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#97A6A0]">
                  {getLocalizedName(categoriesById[selectedIssue.category_id], lang)}
                </p>
              </div>

              <div className="space-y-2.5 rounded-lg border border-slate-100 dark:border-[#2C3834] bg-slate-50/70 dark:bg-[#141B19] p-3 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#286D67] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-medium text-slate-800 dark:text-[#E2DCD0]">
                      {selectedIssue.location_name ||
                        selectedIssue.locality ||
                        t('common.unspecified')}
                    </div>
                    {selectedIssue.latitude !== null && selectedIssue.longitude !== null && (
                      <div className="font-mono-num text-[11px] text-slate-500 dark:text-[#97A6A0]">
                        {selectedIssue.latitude.toFixed(5)}, {selectedIssue.longitude.toFixed(5)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-[#2C3834]">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('dashboard.priorityQueue.columns.reports')}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedIssue.report_count}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#97A6A0]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('dashboard.priorityQueue.columns.affected')}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-[#F4EFE4]">
                    {selectedIssue.total_people_affected}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('dashboard.priorityQueue.columns.severity')}
                  </span>
                  <SeverityMeter value={selectedIssue.effective_severity} />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('dashboard.priorityQueue.columns.department')}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-[#E2DCD0] truncate max-w-[140px]">
                    {selectedIssue.department_id
                      ? getLocalizedName(departmentsById[selectedIssue.department_id], lang)
                      : t('common.unassigned')}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-[#97A6A0]">
                    {t('issues.detail.reportedAt')}
                  </span>
                  <span className="text-slate-700 dark:text-[#E2DCD0]">
                    {formatDateShort(selectedIssue.created_at, lang)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInspectIssue(selectedIssue)}
                className="cs-comic-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#286D67] px-3 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('common.viewDetails')}</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-[#2C3834] bg-slate-50 dark:bg-[#141B19] text-slate-400">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-[#97A6A0]">
                {t('map.selectPrompt')}
              </p>
              {activeCity && (
                <p className="mt-2 text-[11px] font-medium text-[#286D67] dark:text-[#65CFC6]">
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
