import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileImage,
  Lock,
  MapPin,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useCityScopeData } from '../../context/CityScopeDataContext';
import { BACKEND_CAPABILITIES } from '../../lib/capabilities';
import { formatDateTime, getLocalizedName } from '../../lib/format';
import { PriorityBadge, SeverityMeter, StatusBadge } from '../ui/Badges';
import { PriorityBreakdownPanel } from '../ui/PriorityBreakdownPanel';
import type { EnrichedIssue, IssueStatus, LanguageCode } from '../../types/database';

const WORKFLOW_STEPS: IssueStatus[] = [
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
];

const NEXT_STEP_MAP: Partial<Record<IssueStatus, IssueStatus>> = {
  reported: 'verified',
  verified: 'assigned',
  assigned: 'in_progress',
  in_progress: 'resolved',
};

interface IssueDetailDrawerProps {
  issue: EnrichedIssue | null;
  onClose: () => void;
}

export function IssueDetailDrawer({ issue, onClose }: IssueDetailDrawerProps) {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    categories,
    departments,
    reports,
    media,
    statusHistory,
    profilesById,
    accounts,
    authorityAssignments,
    workflowRpcAvailable,
    updateIssueAttributes,
    transitionIssueStatus,
    assignIssueOfficer,
    getSignedMediaUrl,
  } = useCityScopeData();

  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('');
  const [savingDept, setSavingDept] = useState(false);
  const [savingOfficer, setSavingOfficer] = useState(false);
  const [savingSeverity, setSavingSeverity] = useState(false);
  const [runningWorkflow, setRunningWorkflow] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [rejectionReason, setRejectionReason] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolutionFile, setResolutionFile] = useState<File | null>(null);
  const [workflowValidationError, setWorkflowValidationError] = useState<string | null>(null);

  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingMedia, setLoadingMedia] = useState(false);

  const category = useMemo(
    () => categories.find((c) => c.id === issue?.category_id) ?? null,
    [categories, issue?.category_id]
  );

  const issueReports = useMemo(
    () =>
      issue
        ? reports
            .filter((r) => r.issue_id === issue.id)
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        : [],
    [reports, issue]
  );

  const issueMedia = useMemo(
    () => (issue ? media.filter((m) => m.issue_id === issue.id) : []),
    [media, issue]
  );

  const issueHistory = useMemo(
    () =>
      issue
        ? statusHistory
            .filter((h) => h.issue_id === issue.id)
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        : [],
    [statusHistory, issue]
  );

  const eligibleOfficers = useMemo(() => {
    const activeAuths = authorityAssignments.filter((a) => {
      if (!a.is_active) return false;
      if (selectedDeptId && a.department_id !== selectedDeptId) return false;
      if (issue && a.city_id && a.city_id !== issue.city_id) return false;
      return true;
    });
    const allowedUserIds = new Set(activeAuths.map((a) => a.user_id));
    return accounts.filter(
      (acc) =>
        acc.role === 'authority' &&
        acc.is_active !== false &&
        (activeAuths.length === 0 || allowedUserIds.has(acc.id))
    );
  }, [authorityAssignments, accounts, selectedDeptId, issue]);

  useEffect(() => {
    if (!issue) return;
    setSelectedDeptId(issue.department_id ?? '');
    setSelectedOfficerId(issue.assigned_to ?? '');
    setSelectedSeverity(issue.severity_override !== null ? String(issue.severity_override) : '');
  }, [issue]);

  useEffect(() => {
    setActionFeedback(null);
    setRejectionReason('');
    setResolutionNote('');
    setResolutionFile(null);
    setWorkflowValidationError(null);
  }, [issue?.id]);

  useEffect(() => {
    if (!issue || issueMedia.length === 0) {
      setSignedUrls({});
      return;
    }
    let cancelled = false;
    setLoadingMedia(true);

    Promise.all(
      issueMedia.map(async (item) => {
        const url = await getSignedMediaUrl(item.storage_path);
        return [item.id, url] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [id, url] of entries) {
          if (url) map[id] = url;
        }
        setSignedUrls(map);
      })
      .finally(() => {
        if (!cancelled) setLoadingMedia(false);
      });

    return () => {
      cancelled = true;
    };
  }, [issue, issueMedia, getSignedMediaUrl]);

  useEffect(() => {
    if (!issue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [issue, onClose]);

  if (!issue) return null;

  const isClosed = issue.status === 'resolved' || issue.status === 'rejected';
  const nextStep = NEXT_STEP_MAP[issue.status];
  const currentStepIdx = WORKFLOW_STEPS.indexOf(issue.status);

  async function handleSaveDepartment() {
    if (!issue) return;
    setSavingDept(true);
    setActionFeedback(null);
    const res = await updateIssueAttributes(issue.id, {
      department_id: selectedDeptId || null,
    });
    setSavingDept(false);
    setActionFeedback(
      res.ok
        ? { type: 'success', message: t('issues.actions.updateSuccess') }
        : { type: 'error', message: res.error || t('issues.actions.updateError') }
    );
  }

  async function handleSaveSeverity() {
    if (!issue) return;
    setSavingSeverity(true);
    setActionFeedback(null);
    const parsed = selectedSeverity ? Number(selectedSeverity) : null;
    const res = await updateIssueAttributes(issue.id, {
      severity_override: parsed,
    });
    setSavingSeverity(false);
    setActionFeedback(
      res.ok
        ? { type: 'success', message: t('issues.actions.updateSuccess') }
        : { type: 'error', message: res.error || t('issues.actions.updateError') }
    );
  }

  async function handleSaveOfficer() {
    if (!issue) return;
    setSavingOfficer(true);
    setActionFeedback(null);
    const res = await assignIssueOfficer({
      issueId: issue.id,
      departmentId: selectedDeptId || null,
      assignedTo: selectedOfficerId || null,
    });
    setSavingOfficer(false);
    setActionFeedback(
      res.ok
        ? { type: 'success', message: t('issues.actions.updateSuccess') }
        : { type: 'error', message: res.error || t('issues.actions.updateError') }
    );
  }

  async function handleRunWorkflowAction(
    action: 'verify' | 'assign' | 'start_progress' | 'resolve' | 'reject' | 'reopen',
    expectedStatus: IssueStatus
  ) {
    if (!issue) return;
    setWorkflowValidationError(null);
    setActionFeedback(null);

    if (action === 'reject' && !rejectionReason.trim()) {
      setWorkflowValidationError(t('issues.actions.rejectionReasonRequired'));
      return;
    }
    if (action === 'resolve' && (!resolutionNote.trim() || !resolutionFile)) {
      setWorkflowValidationError(t('issues.actions.resolutionRequirements'));
      return;
    }

    setRunningWorkflow(true);
    const res = await transitionIssueStatus({
      issueId: issue.id,
      action,
      departmentId: selectedDeptId || null,
      assignedTo: selectedOfficerId || null,
      note: action === 'reject' ? rejectionReason : action === 'resolve' ? resolutionNote : null,
      resolutionFile: action === 'resolve' ? resolutionFile : null,
    });
    setRunningWorkflow(false);

    if (res.ok) {
      setActionFeedback({
        type: 'success',
        message: t('issues.actions.transitionSuccess', { status: t(`status.${expectedStatus}`) }),
      });
    } else {
      setWorkflowValidationError(res.error || t('issues.actions.updateError'));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={issue.title}>
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="admin-surface relative z-10 w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-white dark:bg-slate-900">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <StatusBadge status={issue.status} />
              <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
              <span className="font-mono-num text-[11px] text-slate-400">
                #{issue.id.slice(0, 8)}
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {issue.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {getLocalizedName(category, lang)}
              {issue.locality ? ` • ${issue.locality}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 bg-[#F7F2E6] dark:bg-[#141A18]">
          {category?.is_individual && (
            <div className="flex items-center gap-2 rounded-xl border border-[#F1D995] bg-[#FAF0CE] px-3 py-2 text-xs font-medium text-[#7A5714]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#9A4B16]" aria-hidden="true" />
              <span>{t('issues.individualPrivacyBadge')}</span>
            </div>
          )}

          {/* 1. Issue Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('issues.detail.sectionInfo')}
            </h3>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">
                {t('issues.detail.description')}
              </div>
              <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 rounded-lg border border-slate-100 p-3">
                {issue.original_description || t('issues.detail.noDescription')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('issues.detail.locationName')}</span>
                </div>
                <div className="font-medium text-slate-900">
                  {issue.location_name || issue.locality || t('common.unspecified')}
                </div>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  <span>{t('issues.detail.exactLocation')}</span>
                </div>
                <div className="font-mono-num font-medium text-slate-900">
                  {issue.latitude !== null && issue.longitude !== null
                    ? `${issue.latitude.toFixed(5)}, ${issue.longitude.toFixed(5)}`
                    : t('common.unspecified')}
                </div>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('issues.detail.reportedAt')}</span>
                </div>
                <div className="font-medium text-slate-900">
                  {formatDateTime(issue.created_at, lang)}
                </div>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('issues.detail.severity')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <SeverityMeter value={issue.effective_severity} />
                  {issue.severity_override === null && category && (
                    <span className="text-[11px] text-slate-500">
                      ({t('issues.detail.categoryDefault', { value: category.default_severity })})
                    </span>
                  )}
                </div>
              </div>
            </div>

            {issue.rejection_reason && (
              <div className="rounded-xl border border-[#E88D75] bg-[#FBE4DF] p-3 text-xs text-[#963626]">
                <span className="font-bold">{t('issues.detail.rejectionReasonLabel')}: </span>
                {issue.rejection_reason}
              </div>
            )}

            {issue.resolution_note && (
              <div className="rounded-xl border border-[#9CD0B4] bg-[#DCEFE4] p-3 text-xs text-[#1D5C48]">
                <span className="font-bold">{t('issues.detail.resolutionNoteLabel')}: </span>
                {issue.resolution_note}
              </div>
            )}
          </section>

          {/* 2. Community Impact */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('issues.detail.sectionImpact')}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500">{t('issues.detail.reportsCount')}</div>
                <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900">
                  {issue.report_count}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500">{t('issues.detail.supportersCount')}</div>
                <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900">
                  {issue.supporter_count}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  <span>{t('issues.detail.affectedCitizens')}</span>
                </div>
                <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900">
                  {issue.total_people_affected}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500">{t('issues.detail.avgUrgency')}</div>
                <div className="font-mono-num mt-1 text-lg font-semibold text-slate-900">
                  {issue.avg_urgency !== null ? `${issue.avg_urgency.toFixed(1)}/3` : '—'}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <PriorityBreakdownPanel
                score={issue.priority_score}
                level={issue.priority_level}
                breakdown={issue.priority_breakdown}
              />
            </div>

            {issueReports.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t('issues.detail.sectionReports', { count: issueReports.length })}
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {issueReports.map((rep) => {
                    const reporter = profilesById[rep.user_id];
                    const reporterLabel =
                      reporter?.full_name || `${rep.user_id.slice(0, 8)}...`;
                    return (
                      <div
                        key={rep.id}
                        className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${
                                rep.kind === 'original'
                                  ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48]'
                                  : 'border-[#A9B6E8] bg-[#E6ECFA] text-[#3B4B85]'
                              }`}
                            >
                              {rep.kind === 'original'
                                ? t('issues.detail.originalReportTag')
                                : t('issues.detail.supportReportTag')}
                            </span>
                            <span className="font-semibold text-slate-800">{reporterLabel}</span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {t(`urgency.${rep.urgency}`)} •{' '}
                            {t('issues.detail.peopleAffectedInline', {
                              count: rep.people_affected,
                            })}{' '}
                            • {formatDateTime(rep.created_at, lang)}
                          </span>
                        </div>
                        {rep.kind === 'support' && rep.description && (
                          <p className="text-slate-700 leading-snug">{rep.description}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 3. Evidence & Media */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('issues.detail.sectionEvidence')}
            </h3>

            {loadingMedia ? (
              <div className="text-xs text-slate-500 py-4">{t('issues.detail.mediaLoading')}</div>
            ) : issueMedia.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                <FileImage className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>{t('issues.detail.noMedia')}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {issueMedia.map((item) => {
                  const url = signedUrls[item.id];
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                    >
                      <div className="px-2.5 py-1.5 border-b border-slate-200 bg-white flex items-center justify-between text-[11px] font-medium text-slate-600">
                        <span>
                          {item.purpose === 'resolution'
                            ? t('issues.detail.mediaResolutionLabel')
                            : t('issues.detail.mediaReportLabel')}
                        </span>
                        <span className="uppercase text-[10px] text-slate-400">
                          {item.media_type}
                        </span>
                      </div>
                      {url ? (
                        item.media_type === 'video' ? (
                          <video src={url} controls className="w-full h-44 object-cover bg-black" />
                        ) : (
                          <a href={url} target="_blank" rel="noreferrer" className="block">
                            <img
                              src={url}
                              alt={issue.title}
                              className="w-full h-44 object-cover hover:opacity-95 transition"
                            />
                          </a>
                        )
                      ) : (
                        <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                          {t('common.noData')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Status Timeline */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('issues.detail.sectionTimeline')}
            </h3>

            {/* 5-step progress track */}
            <div className="grid grid-cols-5 gap-1.5">
              {WORKFLOW_STEPS.map((step, index) => {
                const isDone =
                  issue.status !== 'rejected' &&
                  currentStepIdx >= 0 &&
                  index <= currentStepIdx;
                return (
                  <div key={step} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full ${
                        isDone ? 'bg-[#286D67] dark:bg-[#65CFC6]' : 'bg-[#EFE7D6] dark:bg-[#2C3834]'
                      }`}
                    />
                    <div
                      className={`text-[11px] font-semibold truncate ${
                        isDone ? 'text-[#303D3A]' : 'text-slate-400'
                      }`}
                    >
                      {t(`status.${step}`)}
                    </div>
                  </div>
                );
              })}
            </div>

            {issueHistory.length === 0 ? (
              <p className="text-xs text-slate-500">{t('issues.detail.noHistory')}</p>
            ) : (
              <ol className="space-y-2.5 border-l-2 border-[#E2D9C5] pl-3.5 ml-1">
                {issueHistory.map((entry) => {
                  const actor = profilesById[entry.changed_by];
                  const actorLabel = actor?.full_name || t('issues.detail.systemOrCitizen');
                  return (
                    <li key={entry.id} className="relative text-xs">
                      <span
                        className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full border-2 border-[#FFFDF8] bg-[#286D67]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {entry.from_status ? `${t(`status.${entry.from_status}`)} → ` : ''}
                          {t(`status.${entry.to_status}`)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(entry.created_at, lang)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {t('issues.detail.changedBy', { actor: actorLabel })}
                        {entry.note ? ` — ${entry.note}` : ''}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* 5. Administrative Actions */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('issues.detail.sectionActions')}
            </h3>

            {actionFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                  actionFeedback.type === 'success'
                    ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48]'
                    : 'border-[#E88D75] bg-[#FBE4DF] text-[#963626]'
                }`}
              >
                {actionFeedback.message}
              </div>
            )}

            {/* Enabled DB Actions: Department & Severity Override */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="detail-dept-select"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                >
                  <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t('issues.actions.assignDepartment')}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    id="detail-dept-select"
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    disabled={isClosed || !BACKEND_CAPABILITIES.issueAttributeUpdate}
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#286D67] focus:outline-none disabled:opacity-60"
                  >
                    <option value="">{t('common.unassigned')}</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {getLocalizedName(dept, lang)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleSaveDepartment()}
                    disabled={isClosed || savingDept}
                    className="cs-comic-btn-sm rounded-xl bg-[#286D67] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {savingDept ? t('common.saving') : t('issues.actions.saveDepartment')}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="detail-severity-select"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t('issues.actions.overrideSeverity')}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    id="detail-severity-select"
                    value={selectedSeverity}
                    onChange={(e) => setSelectedSeverity(e.target.value)}
                    disabled={isClosed || !BACKEND_CAPABILITIES.issueAttributeUpdate}
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">{t('issues.actions.useCategoryDefault')}</option>
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={String(lvl)}>
                        {lvl} / 5
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleSaveSeverity()}
                    disabled={isClosed || savingSeverity}
                    className="cs-comic-btn-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {savingSeverity ? t('common.saving') : t('issues.actions.saveSeverity')}
                  </button>
                </div>
              </div>
            </div>

            {workflowRpcAvailable && (
              <div className="space-y-2">
                <label
                  htmlFor="detail-officer-select"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                >
                  <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t('issues.actions.assignOfficer')}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    id="detail-officer-select"
                    value={selectedOfficerId}
                    onChange={(e) => setSelectedOfficerId(e.target.value)}
                    disabled={isClosed}
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">{t('issues.actions.selectOfficer')}</option>
                    {eligibleOfficers.map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.full_name || off.email || off.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleSaveOfficer()}
                    disabled={isClosed || savingOfficer}
                    className="cs-comic-btn-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {savingOfficer ? t('common.saving') : t('issues.actions.saveOfficer')}
                  </button>
                </div>
              </div>
            )}

            {/* Status Workflow & Resolution Proof Section */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  {t('issues.actions.workflowSectionTitle')}
                </span>
                {!workflowRpcAvailable && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {t('common.pendingPhase')}
                  </span>
                )}
              </div>

              {!workflowRpcAvailable && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                  {t('issues.actions.workflowGuardNotice')}
                </div>
              )}

              {workflowValidationError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {workflowValidationError}
                </div>
              )}

              {/* Step Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {issue.status === 'reported' && (
                  <button
                    type="button"
                    onClick={() => void handleRunWorkflowAction('verify', 'verified')}
                    disabled={!workflowRpcAvailable || runningWorkflow}
                    className="cs-comic-btn-sm inline-flex items-center gap-1.5 rounded-xl bg-[#7952A6] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#59367B] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('issues.actions.verifyIssue')}
                  </button>
                )}

                {nextStep && nextStep !== 'resolved' && issue.status !== 'reported' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleRunWorkflowAction(
                        issue.status === 'verified' ? 'assign' : 'start_progress',
                        nextStep
                      )
                    }
                    disabled={!workflowRpcAvailable || runningWorkflow}
                    className="cs-comic-btn-sm inline-flex items-center gap-1.5 rounded-xl bg-[#286D67] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t('issues.actions.advanceStatus', { status: t(`status.${nextStep}`) })}
                  </button>
                )}

                {isClosed && workflowRpcAvailable && (
                  <button
                    type="button"
                    onClick={() => void handleRunWorkflowAction('reopen', 'verified')}
                    disabled={runningWorkflow}
                    className="cs-comic-btn-sm inline-flex items-center gap-1.5 rounded-xl border border-[#F1D995] bg-[#FAF0CE] px-3 py-1.5 text-xs font-semibold text-[#7A5714] hover:bg-[#F5E4AE] disabled:opacity-45 cursor-pointer"
                  >
                    {t('issues.actions.reopenIssue')}
                  </button>
                )}
              </div>

              {/* Reject Form */}
              {(issue.status === 'reported' || issue.status === 'verified') && (
                <div className="rounded-xl border border-[#E2D9C5] p-3 space-y-2">
                  <label
                    htmlFor="rejection-reason-input"
                    className="block text-xs font-medium text-[#303D3A]"
                  >
                    {t('issues.actions.rejectIssue')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="rejection-reason-input"
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder={t('issues.actions.rejectionReasonPlaceholder')}
                      className="flex-1 rounded-xl border border-[#CFC2A8] px-2.5 py-1.5 text-xs focus:border-[#E88D75] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRunWorkflowAction('reject', 'rejected')}
                      disabled={!workflowRpcAvailable || runningWorkflow}
                      className="cs-comic-btn-sm rounded-xl border border-[#E88D75] bg-[#FBE4DF] px-3 py-1.5 text-xs font-semibold text-[#963626] hover:bg-[#F6D3CB] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {t('issues.actions.rejectIssue')}
                    </button>
                  </div>
                </div>
              )}

              {/* Resolve with Mandatory After-Photo + Resolution Note */}
              {(issue.status === 'in_progress' || issue.status === 'assigned') && (
                <div className="rounded-xl border border-[#9CD0B4] bg-[#DCEFE4]/45 p-3 space-y-2.5">
                  <div className="text-xs font-bold text-[#1D5C48]">
                    {t('issues.actions.resolveIssue')}
                  </div>
                  <p className="text-[11px] text-[#286D67]">
                    {t('issues.actions.resolutionRequirements')}
                  </p>
                  <textarea
                    rows={2}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder={t('issues.actions.resolutionNotePlaceholder')}
                    className="w-full rounded-xl border border-[#CFC2A8] bg-[#FFFDF8] px-2.5 py-1.5 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs text-[#303D3A]">
                      <span className="block text-[11px] font-medium mb-1">
                        {t('issues.actions.resolutionPhotoLabel')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setResolutionFile(e.target.files?.[0] ?? null)}
                        className="text-xs text-[#52615D] file:mr-2 file:rounded-lg file:border file:border-[#CFC2A8] file:bg-[#FFFDF8] file:px-2.5 file:py-1 file:text-xs file:font-medium"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleRunWorkflowAction('resolve', 'resolved')}
                      disabled={!workflowRpcAvailable || runningWorkflow}
                      className="cs-comic-btn-sm rounded-xl bg-[#286D67] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {t('issues.actions.resolveIssue')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
