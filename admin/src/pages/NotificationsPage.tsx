import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Check, CheckCheck, Radio } from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatDateTime } from '../lib/format';
import { EmptyState, ErrorBanner, TableSkeleton } from '../components/ui/States';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import type { EnrichedIssue, LanguageCode } from '../types/database';

export function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    notifications,
    unreadCount,
    realtimeConnected,
    issues,
    loading,
    error,
    refreshAll,
    markNotificationRead,
    markAllNotificationsRead,
  } = useCityScopeData();

  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [selectedIssue, setSelectedIssue] = useState<EnrichedIssue | null>(null);

  const issuesById = useMemo(() => {
    const map: Record<string, EnrichedIssue> = {};
    for (const i of issues) map[i.id] = i;
    return map;
  }, [issues]);

  const visibleNotifications = useMemo(() => {
    if (filterMode === 'unread') {
      return notifications.filter((n) => !n.read_at);
    }
    return notifications;
  }, [notifications, filterMode]);

  function getNotificationTypeLabel(type: string): string {
    const known = ['submitted', 'verified', 'assigned', 'in_progress', 'resolved', 'rejected', 'status_change'];
    if (known.includes(type)) {
      return t(`notifications.types.${type}`);
    }
    return type;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            {t('notifications.title')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('notifications.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${
              realtimeConnected
                ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
                : 'border-[#E2D9C5] bg-[#FFFDF8] text-[#6E7D78]'
            }`}
          >
            <Radio className="h-3 w-3" aria-hidden="true" />
            <span>
              {realtimeConnected
                ? t('notifications.realtimeConnected')
                : t('notifications.realtimeConnecting')}
            </span>
          </span>

          <div className="inline-flex rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-0.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                filterMode === 'all'
                  ? 'bg-[#286D67] text-[#FFFDF8]'
                  : 'text-[#52615D] hover:text-[#303D3A]'
              }`}
            >
              {t('notifications.allFilter')} ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                filterMode === 'unread'
                  ? 'bg-[#286D67] text-[#FFFDF8]'
                  : 'text-[#52615D] hover:text-[#303D3A]'
              }`}
            >
              {t('notifications.unreadOnly')} ({unreadCount})
            </button>
          </div>

          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={() => void markAllNotificationsRead()}
            className="cs-comic-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer disabled:cursor-default"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('notifications.markAllRead')}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : visibleNotifications.length === 0 ? (
          <EmptyState
            title={t('notifications.emptyTitle')}
            description={t('notifications.emptyBody')}
            icon={<Bell className="h-5 w-5" />}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleNotifications.map((notif) => {
              const linkedIssue = issuesById[notif.issue_id] ?? null;
              const isUnread = !notif.read_at;
              return (
                <li
                  key={notif.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 transition ${
                    isUnread
                      ? 'bg-[#C9DECE]/35 dark:bg-[#286D67]/20'
                      : 'bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {isUnread && (
                        <span
                          className="h-2 w-2 rounded-full bg-[#286D67] dark:bg-[#65CFC6] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-xs font-semibold text-slate-900">
                        {getNotificationTypeLabel(notif.type)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(notif.created_at, lang)}
                      </span>
                    </div>

                    {linkedIssue ? (
                      <button
                        type="button"
                        onClick={() => setSelectedIssue(linkedIssue)}
                        className="text-xs text-[#286D67] dark:text-[#65CFC6] hover:underline font-semibold text-left cursor-pointer"
                      >
                        {linkedIssue.title}
                      </button>
                    ) : (
                      <div className="font-mono-num text-[11px] text-slate-500">
                        #{notif.issue_id.slice(0, 8)}
                      </div>
                    )}
                  </div>

                  {isUnread && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(notif.id)}
                      className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5 text-[#286D67]" aria-hidden="true" />
                      <span>{t('notifications.markRead')}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <IssueDetailDrawer issue={selectedIssue} onClose={() => setSelectedIssue(null)} />
    </div>
  );
}
