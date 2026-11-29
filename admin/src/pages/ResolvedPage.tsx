import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, CalendarCheck, CheckCircle2, FileImage, MapPin } from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatDateShort, getLocalizedName } from '../lib/format';
import { BeforeAfterSlider } from '../components/resolved/BeforeAfterSlider';
import { CardGridSkeleton, EmptyState, ErrorBanner } from '../components/ui/States';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import type { CategoryRow, DepartmentRow, EnrichedIssue, LanguageCode } from '../types/database';

export function ResolvedPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    issues,
    categories,
    departments,
    media,
    activeCityId,
    globalSearch,
    loading,
    error,
    refreshAll,
    getSignedMediaUrl,
  } = useCityScopeData();

  const [signedUrlByMediaId, setSignedUrlByMediaId] = useState<Record<string, string>>({});
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);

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

  const resolvedIssues = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return issues
      .filter((issue) => {
        if (issue.status !== 'resolved') return false;
        if (activeCityId !== 'all' && issue.city_id !== activeCityId) return false;
        if (q) {
          const hay = [
            issue.title,
            issue.locality ?? '',
            issue.resolution_note ?? '',
            getLocalizedName(categoriesById[issue.category_id], lang),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.resolved_at ?? b.created_at).getTime() -
          new Date(a.resolved_at ?? a.created_at).getTime()
      );
  }, [issues, activeCityId, globalSearch, categoriesById, lang]);

  // Generate signed URLs for before/after photos of resolved issues
  useEffect(() => {
    const resolvedIds = new Set(resolvedIssues.map((i) => i.id));
    const relevantPhotos = media.filter(
      (m) => resolvedIds.has(m.issue_id) && m.media_type === 'photo'
    );
    if (relevantPhotos.length === 0) return;

    let cancelled = false;
    Promise.all(
      relevantPhotos.map(async (m) => {
        const url = await getSignedMediaUrl(m.storage_path);
        return [m.id, url] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [id, url] of entries) {
        if (url) next[id] = url;
      }
      setSignedUrlByMediaId(next);
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedIssues, media, getSignedMediaUrl]);

  const activeDrawerIssue = useMemo(
    () => (selectedIssue ? issues.find((i) => i.id === selectedIssue.id) ?? selectedIssue : null),
    [issues, selectedIssue]
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {t('resolved.title')}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{t('resolved.subtitle')}</p>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : resolvedIssues.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title={t('resolved.emptyTitle')}
            description={t('resolved.emptyBody')}
            icon={<CheckCircle2 className="h-5 w-5 text-[#286D67]" />}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {resolvedIssues.map((issue) => {
            const cat = categoriesById[issue.category_id];
            const dept = issue.department_id ? departmentsById[issue.department_id] : null;
            const beforeMedia = media.find(
              (m) => m.issue_id === issue.id && m.purpose === 'report' && m.media_type === 'photo'
            );
            const afterMedia = media.find(
              (m) =>
                m.issue_id === issue.id && m.purpose === 'resolution' && m.media_type === 'photo'
            );
            const beforeUrl = beforeMedia ? signedUrlByMediaId[beforeMedia.id] : undefined;
            const afterUrl = afterMedia ? signedUrlByMediaId[afterMedia.id] : undefined;

            return (
              <article
                key={issue.id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col"
              >
                <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#286D67]">
                      {getLocalizedName(cat, lang)}
                    </div>
                    <h3 className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug">
                      {issue.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIssue(issue)}
                    className="cs-comic-btn-sm rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                  >
                    {t('common.viewDetails')}
                  </button>
                </div>

                <div className="p-4 space-y-4 flex-1">
                  {beforeUrl && afterUrl ? (
                    <BeforeAfterSlider
                      beforeUrl={beforeUrl}
                      afterUrl={afterUrl}
                      title={issue.title}
                    />
                  ) : beforeUrl || afterUrl ? (
                    <div className="space-y-1.5">
                      <img
                        src={afterUrl ?? beforeUrl}
                        alt={issue.title}
                        className="w-full aspect-[16/10] object-cover rounded-lg border border-slate-200"
                      />
                      <p className="text-[11px] text-slate-500">
                        {t('resolved.singlePhotoNotice', {
                          side: afterUrl ? t('resolved.afterLabel') : t('resolved.beforeLabel'),
                        })}
                      </p>
                    </div>
                  ) : (
                    <div className="aspect-[16/9] rounded-lg border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-center px-4">
                      <FileImage className="h-5 w-5 text-slate-400" aria-hidden="true" />
                      <p className="mt-2 text-xs text-slate-500">{t('resolved.noPhotosNotice')}</p>
                    </div>
                  )}

                  {issue.resolution_note && (
                    <div className="rounded-xl border border-[#9CD0B4] dark:border-[#286D67] bg-[#DCEFE4]/70 dark:bg-[#19382E] p-3 text-xs text-[#1D5C48] dark:text-[#DCEFE4]">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#286D67] dark:text-[#65CFC6] mb-1">
                        {t('resolved.noteLabel')}
                      </div>
                      <p className="leading-relaxed">{issue.resolution_note}</p>
                    </div>
                  )}
                </div>

                <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#6E7D78]" aria-hidden="true" />
                    {issue.locality || issue.location_name || t('common.unspecified')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-[#6E7D78]" aria-hidden="true" />
                    {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarCheck className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
                    {t('resolved.resolvedOn', {
                      date: formatDateShort(issue.resolved_at ?? issue.created_at, lang),
                    })}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <IssueDetailDrawer issue={activeDrawerIssue} onClose={() => setSelectedIssue(null)} />
    </div>
  );
}
