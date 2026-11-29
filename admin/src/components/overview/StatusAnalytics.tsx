import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EnrichedIssue, IssueStatus } from '../../types/database';

const STATUS_META: Array<{
  status: IssueStatus;
  stroke: string;
  dot: string;
}> = [
  { status: 'reported', stroke: '#F1D995', dot: 'bg-[#F1D995]' },
  { status: 'verified', stroke: '#A9B6E8', dot: 'bg-[#A9B6E8]' },
  { status: 'assigned', stroke: '#9B75C7', dot: 'bg-[#9B75C7]' },
  { status: 'in_progress', stroke: '#E8A975', dot: 'bg-[#E8A975]' },
  { status: 'resolved', stroke: '#65CFC6', dot: 'bg-[#65CFC6]' },
  { status: 'rejected', stroke: '#E88D75', dot: 'bg-[#E88D75]' },
];

interface StatusAnalyticsProps {
  issues: EnrichedIssue[];
  onSelectStatus?: (status: IssueStatus) => void;
}

/**
 * Contrasting dark charcoal-teal analytics panel inspired by Dribbble Reference C,
 * visualizing real issue status distribution in an interactive SVG donut chart.
 */
export function StatusAnalytics({ issues, onSelectStatus }: StatusAnalyticsProps) {
  const { t } = useTranslation();
  const [hoveredStatus, setHoveredStatus] = useState<IssueStatus | null>(null);

  const counts = useMemo(() => {
    const map: Record<IssueStatus, number> = {
      reported: 0,
      verified: 0,
      assigned: 0,
      in_progress: 0,
      resolved: 0,
      rejected: 0,
    };
    for (const issue of issues) {
      map[issue.status] = (map[issue.status] ?? 0) + 1;
    }
    return map;
  }, [issues]);

  const total = issues.length;

  // Build SVG donut arcs along circumference C = 2 * pi * 62
  const radius = 62;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    const visibleMeta = STATUS_META.filter(
      (m) => m.status !== 'rejected' || counts.rejected > 0
    );
    const activeTotal = visibleMeta.reduce((acc, m) => acc + counts[m.status], 0);
    const gap = activeTotal > 0 && visibleMeta.filter((m) => counts[m.status] > 0).length > 1 ? 5 : 0;

    return visibleMeta.reduce<{
      offset: number;
      items: Array<{
        status: IssueStatus;
        stroke: string;
        dot: string;
        count: number;
        pct: number;
        arcLength: number;
        dashOffset: number;
      }>;
    }>(
      (acc, meta) => {
        const count = counts[meta.status];
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const rawLength = activeTotal > 0 ? (count / activeTotal) * circumference : 0;
        const arcLength = count > 0 ? Math.max(4, rawLength - gap) : 0;
        return {
          offset: acc.offset + rawLength,
          items: [
            ...acc.items,
            {
              ...meta,
              count,
              pct,
              arcLength,
              dashOffset: -acc.offset,
            },
          ],
        };
      },
      { offset: 0, items: [] }
    ).items;
  }, [counts, total, circumference]);

  const activeSegment = hoveredStatus
    ? segments.find((s) => s.status === hoveredStatus) ?? null
    : null;

  return (
    <section
      aria-label={t('dashboard.statusAnalytics.title')}
      className="cs-overview-enter rounded-3xl border border-[#2C3A37] bg-[#1B2624]/88 dark:bg-[#0F1716]/88 backdrop-blur-xl text-[#FFFDF8] p-5 sm:p-6 shadow-[0_8px_24px_-10px_rgba(16,28,25,0.45)] flex flex-col justify-between gap-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#FFFDF8]">
            {t('dashboard.statusAnalytics.title')}
          </h3>
          <p className="text-xs text-[#A7B8B2] mt-0.5">
            {t('dashboard.statusAnalytics.subtitle')}
          </p>
        </div>
        <span className="font-mono-num rounded-full border border-[#344743] bg-[#243330] px-2.5 py-1 text-[11px] font-semibold text-[#65CFC6] shrink-0">
          {total} {t('dashboard.statusAnalytics.totalCenter')}
        </span>
      </div>

      {/* Contrasting Donut Chart + Interactive Center Readout */}
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-44 w-44 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 164 164"
            className="h-full w-full -rotate-90 overflow-visible"
            role="img"
            aria-label={`${t('dashboard.statusAnalytics.title')} (${total})`}
          >
            {/* Base track */}
            <circle
              cx="82"
              cy="82"
              r={radius}
              fill="none"
              stroke="#293835"
              strokeWidth="18"
            />
            {total > 0 &&
              segments.map((seg) => {
                if (seg.count === 0) return null;
                const isHovered = hoveredStatus === seg.status;
                const dimmed = hoveredStatus !== null && !isHovered;
                return (
                  <circle
                    key={seg.status}
                    cx="82"
                    cy="82"
                    r={radius}
                    fill="none"
                    stroke={seg.stroke}
                    strokeWidth={isHovered ? 21 : 18}
                    strokeLinecap="round"
                    strokeDasharray={`${seg.arcLength} ${circumference}`}
                    strokeDashoffset={seg.dashOffset}
                    opacity={dimmed ? 0.35 : 1}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredStatus(seg.status)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    onClick={() => onSelectStatus?.(seg.status)}
                  />
                );
              })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="font-display font-mono-num text-3xl font-bold tracking-tight text-[#FFFDF8]">
              {activeSegment ? activeSegment.count : total}
            </span>
            <span className="text-[11px] font-medium text-[#A7B8B2] truncate max-w-[100px]">
              {activeSegment
                ? t(`status.${activeSegment.status}`)
                : t('dashboard.statusAnalytics.totalCenter')}
            </span>
          </div>
        </div>

        {/* Clean Legend Rows */}
        <ul className="w-full flex-1 space-y-2">
          {segments.map((seg) => {
            const isHovered = hoveredStatus === seg.status;
            return (
              <li key={seg.status}>
                <button
                  type="button"
                  onMouseEnter={() => setHoveredStatus(seg.status)}
                  onMouseLeave={() => setHoveredStatus(null)}
                  onClick={() => onSelectStatus?.(seg.status)}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                    isHovered
                      ? 'bg-[#263633] text-[#FFFDF8]'
                      : 'bg-[#212E2C]/70 text-[#DCE7E3] hover:bg-[#263633]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-medium truncate">
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${seg.dot}`} aria-hidden="true" />
                    <span className="truncate">{t(`status.${seg.status}`)}</span>
                  </span>
                  <span className="flex items-center gap-2.5 shrink-0 font-mono-num">
                    <span className="font-bold text-[#FFFDF8]">{seg.count}</span>
                    <span className="text-[11px] text-[#98ABA5] w-8 text-right">{seg.pct}%</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
