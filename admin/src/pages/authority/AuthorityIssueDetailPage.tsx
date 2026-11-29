import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAuthorityData } from '../../context/AuthorityContext';
import { formatDateTime, formatRelativePending, getLocalizedName } from '../../lib/format';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../../components/ui/Badges';
import { PriorityBreakdownPanel } from '../../components/ui/PriorityBreakdownPanel';
import { EmptyState } from '../../components/ui/States';
import type {
  AuthorityIssueReportSummary,
  IssueStatus,
  LanguageCode,
} from '../../types/database';

export function AuthorityIssueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    issues,
    categories,
    departments,
    media,
    statusHistory,
    getPermissionsForIssue,
    fetchIssueReports,
    getSignedMediaUrl,
    transitionIssueStatus,
  } = useAuthorityData();

  const issue = useMemo(() => issues.find((i) => i.id === id) ?? null, [issues, id]);
  const category = useMemo(
    () => (issue ? categories.find((c) => c.id === issue.category_id) ?? null : null),
    [categories, issue]
  );
  const department = useMemo(
    () => (issue?.department_id ? departments.find((d) => d.id === issue.department_id) ?? null : null),
    [departments, issue]
  );

  const issueMedia = useMemo(
    () => (issue ? media.filter((m) => m.issue_id === issue.id) : []),
    [media, issue]
  );
  const issueHistory = useMemo(
    () => (issue ? statusHistory.filter((h) => h.issue_id === issue.id) : []),
    [statusHistory, issue]
  );

  const [reports, setReports] = useState<AuthorityIssueReportSummary[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolutionFile, setResolutionFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    if (!issue) return;
    let cancelled = false;
    void fetchIssueReports(issue.id).then((rows) => {
      if (!cancelled) setReports(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [issue, fetchIssueReports]);

  useEffect(() => {
    if (!issue || issueMedia.length === 0) {
      setSignedUrls({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      issueMedia.map(async (item) => [item.id, await getSignedMediaUrl(item.storage_path)] as const)
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [mid, url] of pairs) {
        if (url) next[mid] = url;
      }
      setSignedUrls(next);
    });
    return () => {
      cancelled = true;
    };
  }, [issue, issueMedia, getSignedMediaUrl]);

  if (!issue) {
    return (
      <div className="space-y-4">
        <Link
          to="/authority/issues"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:text-[#286D67] dark:hover:text-[#65CFC6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('authority.backToList')}</span>
        </Link>
        <EmptyState title={t('authority.issueNotFound')} />
      </div>
    );
  }

  const perms = getPermissionsForIssue(issue);
  const isClosed = issue.status === 'resolved' || issue.status === 'rejected';
  const hasAnyPermission = perms.canVerify || perms.canAssign || perms.canResolve || perms.canReject;

  async function handleAction(
    action: 'verify' | 'assign' | 'start_progress' | 'progress_note' | 'resolve' | 'reject',
    nextStatus: IssueStatus
  ) {
    if (!issue) return;
    setFeedback(null);

    if (action === 'progress_note' && !progressNote.trim()) {
      setFeedback({ type: 'error', message: t('authority.progressNoteRequired') });
      return;
    }
    if (action === 'reject' && !rejectionReason.trim()) {
      setFeedback({ type: 'error', message: t('issues.actions.rejectionReasonRequired') });
      return;
    }
    if (action === 'resolve' && (!resolutionNote.trim() || !resolutionFile)) {
      setFeedback({ type: 'error', message: t('issues.actions.resolutionRequirements') });
      return;
    }

    setSubmitting(true);
    const res = await transitionIssueStatus({
      issueId: issue.id,
      action,
      note:
        action === 'reject'
          ? rejectionReason
          : action === 'resolve'
            ? resolutionNote
            : action === 'progress_note'
              ? progressNote
              : note,
      dueAt: dueDate ? new Date(dueDate).toISOString() : null,
      resolutionFile: action === 'resolve' ? resolutionFile : null,
    });
    setSubmitting(false);

    if (res.ok) {
      setFeedback({
        type: 'success',
        message:
          action === 'progress_note'
            ? t('authority.progressNoteSuccess')
            : t('issues.actions.transitionSuccess', { status: t(`status.${nextStatus}`) }),
      });
      setNote('');
      setProgressNote('');
      setRejectionReason('');
      setResolutionNote('');
      setResolutionFile(null);
    } else {
      setFeedback({ type: 'error', message: res.error || t('issues.actions.updateError') });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/authority/issues"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:text-[#286D67] dark:hover:text-[#65CFC6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('authority.backToList')}</span>
        </Link>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-lg border px-2 py-0.5 text-xs font-semibold ${
              issue.assigned_to
                ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
                : 'border-[#E2D9C5] bg-[#EFE7D6]/70 text-[#52615D] dark:border-[#2C3834] dark:bg-[#242E2B] dark:text-[#CBD4CE]'
            }`}
          >
            {issue.assigned_to ? t('authority.assignedToMeBadge') : t('authority.unassignedPoolBadge')}
          </span>
          <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
          <StatusBadge status={issue.status} />
          {issue.isOverdue && (
            <span className="rounded-lg bg-[#FBE4DF] border border-[#E88D75] px-2 py-0.5 text-xs font-bold text-[#963626] dark:bg-[#40211D] dark:border-[#8C4537] dark:text-[#F2A694]">
              {t('authority.overdueBadge')}
            </span>
          )}
        </div>
      </div>

      {category?.is_individual && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#F1D995] dark:border-[#6E5824] bg-[#FAF0CE] dark:bg-[#3A2F16] px-4 py-3 text-xs font-medium text-[#7A5714] dark:text-[#F1D995]">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('authority.privacyNotice')}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {/* Header & Core Info */}
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4">
            <div>
              <span className="text-xs font-bold text-[#286D67] dark:text-[#65CFC6]">
                {getLocalizedName(category, lang)} •{' '}
                {department ? getLocalizedName(department, lang) : t('common.unassigned')}
              </span>
              <h1 className="font-display text-xl font-bold text-[#303D3A] dark:text-[#F4EFE3] mt-1">
                {issue.title}
              </h1>
            </div>

            <p className="text-sm text-[#303D3A] dark:text-[#DCE3DE] rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] p-3">
              {issue.original_description || t('issues.detail.noDescription')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/50 dark:bg-[#242E2B]/60 p-3">
                <div className="flex items-center gap-1.5 text-[#6E7D78] dark:text-[#97A6A0] mb-1">
                  <MapPin className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
                  <span>{t('issues.detail.locationName')}</span>
                </div>
                <div className="font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                  {issue.location_name || issue.locality || t('common.unspecified')}
                </div>
                {issue.latitude !== null && issue.longitude !== null && (
                  <div className="font-mono-num text-[11px] text-[#6E7D78] dark:text-[#97A6A0] mt-1">
                    {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/50 dark:bg-[#242E2B]/60 p-3">
                <div className="flex items-center gap-1.5 text-[#6E7D78] dark:text-[#97A6A0] mb-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('issues.detail.reportedAt')}</span>
                </div>
                <div className="font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                  {formatDateTime(issue.created_at, lang)}
                </div>
                {issue.due_at && (
                  <div className="text-[11px] font-semibold text-[#7A5714] dark:text-[#F1D995] mt-1">
                    {t('authority.dueDateLabel')}: {formatDateTime(issue.due_at, lang)}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/50 dark:bg-[#242E2B]/60 p-3">
                <div className="flex items-center gap-1.5 text-[#6E7D78] dark:text-[#97A6A0] mb-1">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('issues.detail.affectedCitizens')}</span>
                </div>
                <div className="font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                  {issue.report_count} {t('issues.detail.reportsCount')} •{' '}
                  {issue.total_people_affected} {t('issues.detail.affectedCitizens')}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/50 dark:bg-[#242E2B]/60 p-3">
                <div className="text-[#6E7D78] dark:text-[#97A6A0] mb-1">{t('issues.detail.severity')}</div>
                <SeverityMeter value={issue.effective_severity} />
                <div className="text-[11px] text-[#52615D] dark:text-[#CBD4CE] mt-1.5">
                  {t('authority.issueAgeLabel')}:{' '}
                  <span className="font-mono-num font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                    {formatRelativePending(issue.created_at, issue.resolved_at, lang)}
                  </span>{' '}
                  • {t('issues.supportersLabel', { count: issue.supporter_count })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFE7D6] dark:border-[#2C3834]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0] mb-2">
                {t('authority.timelineMetaTitle')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-lg bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 px-2.5 py-1.5">
                  <div className="text-[#6E7D78] dark:text-[#97A6A0]">{t('authority.verifiedAtLabel')}</div>
                  <div className="font-medium text-[#303D3A] dark:text-[#F4EFE3]">
                    {issue.verified_at ? formatDateTime(issue.verified_at, lang) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 px-2.5 py-1.5">
                  <div className="text-[#6E7D78] dark:text-[#97A6A0]">{t('authority.assignedAtLabel')}</div>
                  <div className="font-medium text-[#303D3A] dark:text-[#F4EFE3]">
                    {issue.assigned_at ? formatDateTime(issue.assigned_at, lang) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 px-2.5 py-1.5">
                  <div className="text-[#6E7D78] dark:text-[#97A6A0]">{t('authority.inProgressAtLabel')}</div>
                  <div className="font-medium text-[#303D3A] dark:text-[#F4EFE3]">
                    {issue.in_progress_at ? formatDateTime(issue.in_progress_at, lang) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 px-2.5 py-1.5">
                  <div className="text-[#6E7D78] dark:text-[#97A6A0]">{t('authority.resolvedAtLabel')}</div>
                  <div className="font-medium text-[#303D3A] dark:text-[#F4EFE3]">
                    {issue.resolved_at ? formatDateTime(issue.resolved_at, lang) : '—'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Explainable Server Priority Breakdown (Read-Only for Authority) */}
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5">
            <PriorityBreakdownPanel
              score={issue.priority_score}
              level={issue.priority_level}
              breakdown={issue.priority_breakdown}
              readOnlyNotice={t('authority.priorityReadOnlyNotice')}
            />
          </section>

          {/* Media */}
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
              {t('issues.detail.sectionEvidence')}
            </h2>
            {issueMedia.length === 0 ? (
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">{t('issues.detail.noMedia')}</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {issueMedia.map((m) => {
                  const url = signedUrls[m.id];
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] overflow-hidden"
                    >
                      <div className="bg-[#EFE7D6]/70 dark:bg-[#242E2B] px-3 py-1.5 text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE]">
                        {m.purpose === 'resolution'
                          ? t('issues.detail.mediaResolutionLabel')
                          : t('issues.detail.mediaReportLabel')}
                      </div>
                      {url ? (
                        m.media_type === 'video' ? (
                          <video src={url} controls className="w-full h-44 bg-black object-contain" />
                        ) : (
                          <img src={url} alt={issue.title} className="w-full h-44 object-cover" />
                        )
                      ) : (
                        <div className="h-32 flex items-center justify-center text-xs text-[#6E7D78]">
                          {t('common.loading')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Anonymized Citizen Reports */}
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
              {t('authority.citizenReportsTitle', { count: reports.length })}
            </h2>
            {reports.length === 0 ? (
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">{t('authority.noCitizenReports')}</p>
            ) : (
              <div className="space-y-2.5">
                {reports.map((rep) => (
                  <div
                    key={rep.report_id}
                    className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 p-3 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                      <span className="font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {t('authority.reporterRedacted')}
                      </span>
                      <span>
                        {t(`urgency.${rep.urgency}`)} • {rep.people_affected} •{' '}
                        {formatDateTime(rep.created_at, lang)}
                      </span>
                    </div>
                    {rep.description && (
                      <p className="text-[#303D3A] dark:text-[#DCE3DE]">{rep.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Status Actions & Timeline */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
              {t('issues.actions.workflowSectionTitle')}
            </h2>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  feedback.type === 'success'
                    ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
                    : 'border-[#E88D75] bg-[#FBE4DF] text-[#963626] dark:border-[#8C4537] dark:bg-[#40211D] dark:text-[#F2A694]'
                }`}
              >
                {feedback.message}
              </div>
            )}

            {!hasAnyPermission && !isClosed && (
              <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#EFE7D6]/60 dark:bg-[#242E2B] px-3 py-2.5 text-xs text-[#52615D] dark:text-[#CBD4CE]">
                {t('authority.noPermissionsNotice')}
              </div>
            )}

            {!isClosed && hasAnyPermission && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                    {t('authority.noteLabel')}
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('authority.notePlaceholder')}
                    className="w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/50 dark:bg-[#242E2B] px-3 py-1.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
                  />
                </div>

                {issue.status === 'verified' && perms.canAssign && (
                  <div>
                    <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                      {t('authority.dueDateLabel')}
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/50 dark:bg-[#242E2B] px-3 py-1.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {issue.status === 'reported' && perms.canVerify && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAction('verify', 'verified')}
                      className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#7952A6] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#59367B] disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('issues.actions.verifyIssue')}</span>
                    </button>
                  )}

                  {issue.status === 'verified' && perms.canAssign && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAction('assign', 'assigned')}
                      className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
                    >
                      <span>{t('issues.actions.advanceStatus', { status: t('status.assigned') })}</span>
                    </button>
                  )}

                  {issue.status === 'assigned' && (perms.canAssign || perms.canResolve) && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAction('start_progress', 'in_progress')}
                      className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
                    >
                      <span>{t('issues.actions.advanceStatus', { status: t('status.in_progress') })}</span>
                    </button>
                  )}
                </div>

                {(issue.status === 'assigned' || issue.status === 'in_progress') &&
                  (perms.canAssign || perms.canResolve) && (
                    <div className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 p-3 space-y-2">
                      <label
                        htmlFor="authority-progress-note"
                        className="block text-xs font-bold text-[#303D3A] dark:text-[#F4EFE3]"
                      >
                        {t('authority.progressNoteTitle')}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="authority-progress-note"
                          type="text"
                          value={progressNote}
                          onChange={(e) => setProgressNote(e.target.value)}
                          placeholder={t('authority.progressNotePlaceholder')}
                          className="flex-1 rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#FFFDF8] dark:bg-[#1B2321] px-2.5 py-1.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
                        />
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleAction('progress_note', issue.status)}
                          className="cs-comic-btn-sm rounded-xl border border-[#286D67] bg-[#FFFDF8] dark:bg-[#1B2321] px-3 py-1.5 text-xs font-semibold text-[#286D67] dark:text-[#65CFC6] hover:bg-[#DCEFE4]/50 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {t('authority.addProgressNote')}
                        </button>
                      </div>
                    </div>
                  )}

                {(issue.status === 'assigned' || issue.status === 'in_progress') && perms.canResolve && (
                  <div className="rounded-xl border border-[#9CD0B4] bg-[#DCEFE4]/45 dark:border-[#286D67] dark:bg-[#19382E] p-3 space-y-2.5">
                    <div className="text-xs font-bold text-[#1D5C48] dark:text-[#65CFC6]">
                      {t('issues.actions.resolveIssue')}
                    </div>
                    <p className="text-[11px] text-[#286D67] dark:text-[#C9DECE]">
                      {t('issues.actions.resolutionRequirements')}
                    </p>
                    <textarea
                      rows={2}
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder={t('issues.actions.resolutionNotePlaceholder')}
                      className="w-full rounded-xl border border-[#CFC2A8] bg-[#FFFDF8] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setResolutionFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-xs text-[#52615D] file:mr-2 file:rounded-lg file:border file:border-[#CFC2A8] file:bg-[#FFFDF8] file:px-2.5 file:py-1 file:text-xs"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAction('resolve', 'resolved')}
                      className="cs-comic-btn rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
                    >
                      {t('issues.actions.resolveIssue')}
                    </button>
                  </div>
                )}

                {(issue.status === 'reported' || issue.status === 'verified') && perms.canReject && (
                  <div className="rounded-xl border border-[#E88D75] bg-[#FBE4DF]/45 dark:border-[#8C4537] dark:bg-[#40211D] p-3 space-y-2">
                    <label className="block text-xs font-bold text-[#963626] dark:text-[#F2A694]">
                      {t('issues.actions.rejectIssue')}
                    </label>
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder={t('issues.actions.rejectionReasonPlaceholder')}
                      className="w-full rounded-xl border border-[#E88D75] bg-[#FFFDF8] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAction('reject', 'rejected')}
                      className="cs-comic-btn-sm rounded-xl border border-[#E88D75] bg-[#FBE4DF] px-3 py-1.5 text-xs font-semibold text-[#963626] hover:bg-[#F6D3CB] disabled:opacity-50 cursor-pointer"
                    >
                      {t('issues.actions.rejectIssue')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Status History Timeline */}
          <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
              {t('issues.detail.sectionTimeline')}
            </h2>
            {issueHistory.length === 0 ? (
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">{t('issues.detail.noHistory')}</p>
            ) : (
              <ol className="space-y-2.5">
                {issueHistory.map((h) => (
                  <li
                    key={h.id}
                    className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/60 dark:bg-[#242E2B]/60 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={h.to_status} />
                      <span className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
                        {formatDateTime(h.created_at, lang)}
                      </span>
                    </div>
                    {h.note && <p className="text-[#303D3A] dark:text-[#DCE3DE]">{h.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
