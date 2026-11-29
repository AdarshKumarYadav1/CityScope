import type { PriorityLevel } from '../types/database';

const LEVEL_RANK: Record<PriorityLevel, number> = {
  critical: 1,
  high: 2,
  medium: 3,
  low: 4,
};

export interface PrioritySortable {
  status: string;
  priority_level: PriorityLevel | null;
  priority_score: number | null;
  isOverdue?: boolean;
  is_overdue?: boolean;
  created_at: string;
  report_count?: number;
}

export function compareByPriorityQueue(a: PrioritySortable, b: PrioritySortable): number {
  const aClosed = a.status === 'resolved' || a.status === 'rejected' ? 1 : 0;
  const bClosed = b.status === 'resolved' || b.status === 'rejected' ? 1 : 0;
  if (aClosed !== bClosed) return aClosed - bClosed;

  const aRank = a.priority_level ? LEVEL_RANK[a.priority_level] : 5;
  const bRank = b.priority_level ? LEVEL_RANK[b.priority_level] : 5;
  if (aRank !== bRank) return aRank - bRank;

  const aScore = a.priority_score ?? -1;
  const bScore = b.priority_score ?? -1;
  if (aScore !== bScore) return bScore - aScore;

  const aOver = Boolean(a.isOverdue ?? a.is_overdue);
  const bOver = Boolean(b.isOverdue ?? b.is_overdue);
  if (aOver !== bOver) return Number(bOver) - Number(aOver);

  if ((a.report_count ?? 0) !== (b.report_count ?? 0) && aScore === -1 && bScore === -1) {
    return (b.report_count ?? 0) - (a.report_count ?? 0);
  }

  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}
