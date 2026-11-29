import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { CitizenShell } from '../components/CitizenShell';
import { Banner, Button, Card, EmptyState, LoadingState, StatusBadge } from '../components/ui';
import {
  fetchCitizenNotifications,
  markAllCitizenNotificationsRead,
  markCitizenNotificationRead,
  type CitizenNotificationItem,
} from '../lib/citizenApi';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Notifications'>;

const KNOWN_NOTIF_TYPES = [
  'submitted',
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'progress_note',
  'resolved',
  'rejected',
  'status_change',
];

export function NotificationsScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const isHindi = i18n.language === 'hi';

  const [notifications, setNotifications] = useState<CitizenNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');

  const loadNotifications = useCallback(async () => {
    if (!session?.user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorKey(null);
    try {
      const items = await fetchCitizenNotifications(session.user.id);
      setNotifications(items);
    } catch {
      setErrorKey('notifications.loadError');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications]
  );

  const visibleNotifications = useMemo(
    () =>
      filterMode === 'unread' ? notifications.filter((n) => !n.read_at) : notifications,
    [notifications, filterMode]
  );

  async function handleMarkRead(item: CitizenNotificationItem) {
    if (!session?.user?.id || item.read_at) return;
    try {
      const readAt = await markCitizenNotificationRead(item.id, session.user.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read_at: readAt } : n))
      );
    } catch {
      setErrorKey('notifications.loadError');
    }
  }

  async function handleMarkAllRead() {
    if (!session?.user?.id || unreadCount === 0) return;
    try {
      const readAt = await markAllCitizenNotificationsRead(session.user.id);
      setNotifications((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: readAt })));
    } catch {
      setErrorKey('notifications.loadError');
    }
  }

  async function handleOpenNotification(item: CitizenNotificationItem) {
    if (!item.read_at && session?.user?.id) {
      void handleMarkRead(item);
    }
    navigation.navigate('IssueDetail', { issueId: item.issue_id });
  }

  function formatTimestamp(iso: string): string {
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16);
    }
  }

  function formatTypeLabel(type: string): string {
    return KNOWN_NOTIF_TYPES.includes(type)
      ? t(`notifications.types.${type}`)
      : t('notifications.types.status_change');
  }

  return (
    <CitizenShell
      activeRoute="Notifications"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('notifications.screenTitle')}
    >
      <View className="flex-row items-start justify-between gap-3 mb-4 flex-wrap">
        <View className="flex-1 min-w-[220px]">
          <Text className="text-2xl font-bold text-foreground">
            {t('notifications.screenTitle')}
          </Text>
          <Text className="text-sm text-muted mt-1">{t('notifications.subtitle')}</Text>
        </View>
        <View className="flex-row gap-2 flex-wrap">
          <Button
            label={t('common.refresh')}
            variant="secondary"
            onPress={() => void loadNotifications()}
          />
          <Button
            label={t('notifications.markAllRead')}
            variant="secondary"
            disabled={unreadCount === 0}
            onPress={() => void handleMarkAllRead()}
          />
        </View>
      </View>

      <View className="flex-row gap-2 mb-4 flex-wrap">
        <Pressable
          onPress={() => setFilterMode('all')}
          accessibilityRole="button"
          accessibilityState={{ selected: filterMode === 'all' }}
          className={`min-h-[40px] px-3.5 py-2 rounded-md border justify-center ${
            filterMode === 'all'
              ? 'bg-primary border-primary'
              : 'bg-surface border-border-subtle'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              filterMode === 'all' ? 'text-primary-foreground' : 'text-foreground'
            }`}
          >
            {t('notifications.allFilter', { count: notifications.length })}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilterMode('unread')}
          accessibilityRole="button"
          accessibilityState={{ selected: filterMode === 'unread' }}
          className={`min-h-[40px] px-3.5 py-2 rounded-md border justify-center ${
            filterMode === 'unread'
              ? 'bg-primary border-primary'
              : 'bg-surface border-border-subtle'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              filterMode === 'unread' ? 'text-primary-foreground' : 'text-foreground'
            }`}
          >
            {t('notifications.unreadFilter', { count: unreadCount })}
          </Text>
        </Pressable>
      </View>

      {errorKey ? <Banner variant="error" message={t(errorKey)} className="mb-4" /> : null}

      {loading ? (
        <LoadingState message={t('common.loading')} />
      ) : visibleNotifications.length === 0 ? (
        <Card className="p-6">
          <EmptyState message={t('notifications.emptyTitle')} />
          <Text className="text-sm text-muted text-center mt-2">
            {t('notifications.emptyBody')}
          </Text>
        </Card>
      ) : (
        <View className="gap-3">
          {visibleNotifications.map((item) => {
            const unread = !item.read_at;
            return (
              <Card
                key={item.id}
                className={unread ? 'border-primary bg-success-bg/40' : ''}
              >
                <View className="flex-row items-start justify-between gap-3 flex-wrap">
                  <View className="flex-1 min-w-[200px] gap-1">
                    <View className="flex-row items-center gap-2 flex-wrap">
                      {unread ? (
                        <View className="h-2.5 w-2.5 rounded-full bg-primary" />
                      ) : null}
                      <Text className="text-sm font-bold text-foreground">
                        {formatTypeLabel(item.type)}
                      </Text>
                      {item.issue_status ? <StatusBadge status={item.issue_status} /> : null}
                    </View>

                    {item.issue_title ? (
                      <Text className="text-sm font-semibold text-foreground mt-0.5">
                        {item.issue_title}
                        {item.issue_locality ? ` • ${item.issue_locality}` : ''}
                      </Text>
                    ) : null}

                    <Text className="text-xs text-muted">{formatTimestamp(item.created_at)}</Text>
                  </View>

                  <View className="flex-row items-center gap-2">
                    {unread ? (
                      <Button
                        label={t('notifications.markRead')}
                        variant="secondary"
                        onPress={() => void handleMarkRead(item)}
                      />
                    ) : null}
                    <Button
                      label={t('notifications.viewIssue')}
                      onPress={() => void handleOpenNotification(item)}
                    />
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </CitizenShell>
  );
}
