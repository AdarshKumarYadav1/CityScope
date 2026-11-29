import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { HeatLayer, type HeatLatLng } from 'leaflet.heat';
import { useTranslation } from 'react-i18next';
import { parsePostgisPoint } from '../../lib/geo';
import { getLocalizedName } from '../../lib/format';
import type {
  CategoryRow,
  CityRow,
  EnrichedIssue,
  HeatmapPoint,
  HotspotCluster,
  IssueStatus,
  LanguageCode,
  PriorityLevel,
} from '../../types/database';

const STATUS_COLORS: Record<IssueStatus, string> = {
  reported: '#6E7D78',
  verified: '#6478BD',
  assigned: '#7952A6',
  in_progress: '#D4A73C',
  resolved: '#286D67',
  rejected: '#E88D75',
};

const HOTSPOT_PRIORITY_COLORS: Record<PriorityLevel, string> = {
  critical: '#963626',
  high: '#D97706',
  medium: '#7952A6',
  low: '#286D67',
};

interface LeafletIssueMapProps {
  issues: EnrichedIssue[];
  categoriesById: Record<string, CategoryRow>;
  activeCity: CityRow | null;
  tileUrl: string;
  tileAttribution: string;
  selectedIssueId?: string | null;
  onSelectIssue?: (issue: EnrichedIssue) => void;
  showMarkers?: boolean;
  showHeatmap?: boolean;
  showHotspots?: boolean;
  heatmapPoints?: HeatmapPoint[];
  hotspots?: HotspotCluster[];
  hotspotClusterDistanceMeters?: number;
  selectedClusterId?: number | null;
  onSelectHotspot?: (hotspot: HotspotCluster) => void;
  heightClassName?: string;
}

export function LeafletIssueMap({
  issues,
  categoriesById,
  activeCity,
  tileUrl,
  tileAttribution,
  selectedIssueId,
  onSelectIssue,
  showMarkers = true,
  showHeatmap = false,
  showHotspots = false,
  heatmapPoints = [],
  hotspots = [],
  hotspotClusterDistanceMeters = 300,
  selectedClusterId = null,
  onSelectHotspot,
  heightClassName = 'h-[340px]',
}: LeafletIssueMapProps) {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const hotspotsLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<HeatLayer | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [23.2599, 77.4126], // Fallback before city record arrives
      zoom: 12,
      zoomControl: true,
    });

    const hotspotsGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    hotspotsLayerRef.current = hotspotsGroup;
    markersLayerRef.current = markersGroup;

    return () => {
      if (heatLayerRef.current) {
        map.removeLayer(heatLayerRef.current as unknown as L.Layer);
        heatLayerRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      hotspotsLayerRef.current = null;
    };
  }, []);

  // Update tile layer when settings change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileUrl) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextTile = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: tileAttribution || '© OpenStreetMap contributors',
    }).addTo(map);
    tileLayerRef.current = nextTile;
  }, [tileUrl, tileAttribution]);

  // Center / fit bounds to active city (or visible spatial points when All Cities is selected)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (activeCity) {
      if (
        activeCity.bounds_south !== null &&
        activeCity.bounds_west !== null &&
        activeCity.bounds_north !== null &&
        activeCity.bounds_east !== null
      ) {
        map.fitBounds(
          [
            [activeCity.bounds_south, activeCity.bounds_west],
            [activeCity.bounds_north, activeCity.bounds_east],
          ],
          { padding: [20, 20], maxZoom: 13 }
        );
        return;
      }

      const center = parsePostgisPoint(activeCity.center);
      if (center) {
        map.setView([center.latitude, center.longitude], 12);
      }
      return;
    }

    const coords: Array<[number, number]> = [];
    for (const p of heatmapPoints) {
      if (Number.isFinite(p.latitude) && Number.isFinite(p.longitude)) {
        coords.push([p.latitude, p.longitude]);
      }
    }
    for (const h of hotspots) {
      if (Number.isFinite(h.centroid_latitude) && Number.isFinite(h.centroid_longitude)) {
        coords.push([h.centroid_latitude, h.centroid_longitude]);
      }
    }
    for (const i of issues) {
      if (i.latitude !== null && i.longitude !== null) {
        coords.push([i.latitude, i.longitude]);
      }
    }
    if (coords.length > 0 && typeof L.latLngBounds === 'function') {
      const bounds = L.latLngBounds(coords);
      if (typeof bounds?.isValid === 'function' && bounds.isValid()) {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13 });
      }
    }
  }, [activeCity, heatmapPoints, hotspots, issues]);

  // Render Heatmap Layer (leaflet.heat)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const validLatLngs: HeatLatLng[] = showHeatmap
      ? heatmapPoints
          .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
          .map((p) => [p.latitude, p.longitude, Math.max(0.05, Math.min(1.0, p.weight))])
      : [];

    if (!showHeatmap || validLatLngs.length === 0) {
      if (heatLayerRef.current) {
        map.removeLayer(heatLayerRef.current as unknown as L.Layer);
        heatLayerRef.current = null;
      }
      return;
    }

    if (heatLayerRef.current) {
      heatLayerRef.current.setLatLngs(validLatLngs);
      return;
    }

    if (typeof HeatLayer === 'function') {
      const layer = new HeatLayer(validLatLngs, {
        radius: 28,
        blur: 20,
        maxZoom: 16,
        max: 1.0,
        minOpacity: 0.35,
        gradient: {
          0.25: '#65CFC6',
          0.5: '#F1D995',
          0.75: '#E88D75',
          1.0: '#963626',
        },
      });
      (layer as unknown as { addTo: (m: L.Map) => unknown }).addTo(map);
      heatLayerRef.current = layer;
    }
  }, [showHeatmap, heatmapPoints]);

  // Render Hotspot Clusters Layer
  useEffect(() => {
    const layer = hotspotsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showHotspots) return;

    for (const hotspot of hotspots) {
      if (
        !Number.isFinite(hotspot.centroid_latitude) ||
        !Number.isFinite(hotspot.centroid_longitude)
      ) {
        continue;
      }

      const isSelected = hotspot.cluster_id === selectedClusterId;
      const color =
        (hotspot.max_priority_level && HOTSPOT_PRIORITY_COLORS[hotspot.max_priority_level]) ||
        '#286D67';
      const circleRadius = Math.max(
        hotspot.radius_meters || 0,
        hotspotClusterDistanceMeters,
        120
      );

      if (typeof L.circle === 'function') {
        const zoneCircle = L.circle(
          [hotspot.centroid_latitude, hotspot.centroid_longitude],
          {
            radius: circleRadius,
            color,
            weight: isSelected ? 2.5 : 1.5,
            dashArray: isSelected ? undefined : '5 5',
            fillColor: color,
            fillOpacity: isSelected ? 0.22 : 0.12,
          }
        );
        zoneCircle.on('click', () => {
          onSelectHotspot?.(hotspot);
        });
        zoneCircle.addTo(layer);
      }

      const marker = L.circleMarker(
        [hotspot.centroid_latitude, hotspot.centroid_longitude],
        {
          radius: isSelected ? 15 : 12,
          color: isSelected ? '#0F172A' : '#FFFDF8',
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: 0.95,
        }
      );

      const catName = getLocalizedName(categoriesById[hotspot.dominant_category_id], lang);
      const locLabel = hotspot.locality || t('common.unspecified');

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 min-w-[190px]';

      const titleEl = document.createElement('div');
      titleEl.className = 'font-bold text-slate-900';
      titleEl.textContent = t('map.selectedHotspot', { id: hotspot.cluster_id });

      const catEl = document.createElement('div');
      catEl.className = 'text-slate-700';
      catEl.textContent = `${catName} • ${locLabel}`;

      const metricsEl = document.createElement('div');
      metricsEl.className = 'text-slate-600 font-medium';
      metricsEl.textContent = `${hotspot.issue_count} ${t('map.hotspotIssuesLabel')} • ${hotspot.total_reports} ${t('map.hotspotReportsLabel')}`;

      popupEl.append(titleEl, catEl, metricsEl);
      marker.bindPopup(popupEl);

      marker.on('click', () => {
        onSelectHotspot?.(hotspot);
      });

      marker.addTo(layer);
    }
  }, [
    showHotspots,
    hotspots,
    hotspotClusterDistanceMeters,
    selectedClusterId,
    categoriesById,
    lang,
    onSelectHotspot,
    t,
  ]);

  // Render individual issue markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showMarkers) return;

    for (const issue of issues) {
      if (issue.latitude === null || issue.longitude === null) continue;
      const isSelected = issue.id === selectedIssueId;
      const color = STATUS_COLORS[issue.status] ?? '#0F766E';
      const radius = isSelected ? 10 : Math.min(11, 6 + Math.floor(issue.report_count / 3));

      const marker = L.circleMarker([issue.latitude, issue.longitude], {
        radius,
        color: isSelected ? '#0F172A' : '#FFFFFF',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });

      const catName = getLocalizedName(categoriesById[issue.category_id], lang);
      const statusLabel = t(`status.${issue.status}`);
      const localityText = issue.locality || issue.location_name || t('common.unspecified');

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 min-w-[180px]';

      const titleEl = document.createElement('div');
      titleEl.className = 'font-semibold text-slate-900';
      titleEl.textContent = issue.title;

      const metaEl = document.createElement('div');
      metaEl.className = 'text-slate-600';
      metaEl.textContent = `${catName} • ${localityText}`;

      const statsEl = document.createElement('div');
      statsEl.className = 'text-slate-500 font-medium';
      statsEl.textContent = `${statusLabel} • ${issue.report_count} ${t('dashboard.priorityQueue.columns.reports')}`;

      popupEl.append(titleEl, metaEl, statsEl);
      marker.bindPopup(popupEl);

      marker.on('click', () => {
        onSelectIssue?.(issue);
      });

      marker.addTo(layer);
    }
  }, [showMarkers, issues, categoriesById, lang, selectedIssueId, onSelectIssue, t]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-2xl overflow-hidden z-0 shadow-[0_8px_28px_-14px_rgba(48,61,58,0.18)] ${heightClassName}`}
      aria-label={t('map.title')}
    />
  );
}
