import type { LanguageCode } from '../types/database';

export function getLocalizedName(
  item: { name_en: string; name_hi: string } | null | undefined,
  lang: LanguageCode
): string {
  if (!item) return '—';
  return lang === 'hi' ? item.name_hi || item.name_en : item.name_en || item.name_hi;
}

export function formatDateTime(iso: string | null | undefined, lang: LanguageCode): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatDateShort(iso: string | null | undefined, lang: LanguageCode): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getDaysPending(createdAt: string, resolvedAt?: string | null): number {
  const start = new Date(createdAt).getTime();
  const end = resolvedAt ? new Date(resolvedAt).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
}

export function formatRelativePending(
  createdAt: string,
  resolvedAt: string | null,
  lang: LanguageCode
): string {
  const start = new Date(createdAt).getTime();
  const end = resolvedAt ? new Date(resolvedAt).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const diffHours = Math.max(0, Math.floor((end - start) / (1000 * 60 * 60)));
  if (diffHours < 1) {
    return lang === 'hi' ? 'अभी' : '< 1h';
  }
  if (diffHours < 24) {
    return lang === 'hi' ? `${diffHours} घंटे` : `${diffHours}h`;
  }
  const days = Math.floor(diffHours / 24);
  return lang === 'hi' ? `${days} दिन` : `${days}d`;
}
