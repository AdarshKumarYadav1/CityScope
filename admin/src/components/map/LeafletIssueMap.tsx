import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useTranslation } from 'react-i18next';
import { parsePostgisPoint } from '../../lib/geo';
import { getLocalizedName } from '../../lib/format';
import type {
  CategoryRow,
  CityRow,
  EnrichedIssue,
  IssueStatus,
  LanguageCode,
} from '../../types/database';

const STATUS_COLORS: Record<IssueStatus, string> = {
  reported: '#6E7D78',
  verified: '#6478BD',
  assigned: '#7952A6',
  in_progress: '#D4A73C',
  resolved: '#286D67',
  rejected: '#E88D75',
};

interface LeafletIssueMapProps {
  issues: EnrichedIssue[];
  categoriesById: Record<string, CategoryRow>;
  activeCity: CityRow | null;
  tileUrl: string;
  tileAttribution: string;
  selectedIssueId?: string | null;
  onSelectIssue?: (issue: EnrichedIssue) => void;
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
  heightClassName = 'h-[340px]',
}: LeafletIssueMapProps) {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [23.2599, 77.4126], // Bhopal fallback before city record arrives
      zoom: 12,
      zoomControl: true,
    });

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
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

  // Center / fit bounds to active city
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeCity) return;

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
  }, [activeCity]);

  // Render issue markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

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
  }, [issues, categoriesById, lang, selectedIssueId, onSelectIssue, t]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] overflow-hidden z-0 ${heightClassName}`}
      aria-label={t('map.title')}
    />
  );
}
