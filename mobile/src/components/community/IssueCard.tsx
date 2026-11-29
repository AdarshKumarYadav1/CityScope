import { useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PriorityBadge, StatusBadge } from '../ui';
import { SupportIssuePanel } from '../SupportIssuePanel';
import { CommunityIcon } from './CommunityIcon';
import { getUserInitials } from './UserProfilePanel';
import type { CitizenCategory, CitizenDepartment, CommunityFeedItem } from '../../lib/citizenApi';
import type { SubmitReportResult } from '../../lib/duplicates';

interface IssueCardProps {
  item: CommunityFeedItem;
  category?: CitizenCategory;
  department?: CitizenDepartment;
  currentUserName: string;
  peopleOptions: number[];
  isHindi: boolean;
  onOpenDetail: (issueId: string) => void;
  onSupported: (res: SubmitReportResult, title: string) => void;
}

export function IssueCard({
  item,
  category,
  department,
  currentUserName,
  peopleOptions,
  isHindi,
  onOpenDetail,
  onSupported,
}: IssueCardProps) {
  const { t } = useTranslation();
  const [shareNote, setShareNote] = useState(false);

  const showThumbnail = Boolean(item.thumbnailUrl && !item.is_individual);
  const categoryName = category ? (isHindi ? category.name_hi : category.name_en) : '—';
  const departmentName = department ? (isHindi ? department.name_hi : department.name_en) : null;

  const reporterLabel = item.is_own_issue
    ? t('community.ownReporter', { name: currentUserName })
    : item.is_individual
    ? t('community.anonymousResident')
    : t('community.neighbourhoodReporter', {
        area: item.locality || item.location_name || categoryName,
      });

  const avatarSeed = item.is_own_issue
    ? getUserInitials(currentUserName)
    : categoryName.slice(0, 2).toUpperCase();

  function formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  }

  function urgencyLabel(u: 1 | 2 | 3): string {
    if (u === 3) return t('report.urgencyHigh');
    if (u === 1) return t('report.urgencyLow');
    return t('report.urgencyMedium');
  }

  async function handleShare() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      onOpenDetail(item.issue_id);
      return;
    }
    const url = `${window.location.origin}/portal/issues/${item.issue_id}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: item.title, url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareNote(true);
        window.setTimeout(() => setShareNote(false), 2200);
      }
    } catch {
      // Dismissed share sheet cleanly
    }
  }

  return (
    <View
      className={`rounded-3xl ${
        Platform.OS === 'web' ? 'cs-glass-card' : 'bg-surface'
      } border border-border-subtle p-5`}
    >
      {/* Header: Avatar, Privacy-Safe Reporter Attribution, Time, Category, Badges & Menu */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <View className="h-10 w-10 rounded-full bg-olive-soft border border-olive-border items-center justify-center shrink-0">
            <Text className="text-xs font-bold text-olive">{avatarSeed}</Text>
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
              {reporterLabel}
            </Text>
            <View className="flex-row items-center gap-1.5 flex-wrap mt-0.5">
              <Text className="text-xs text-subtle">{formatDate(item.created_at)}</Text>
              <Text className="text-xs text-subtle">•</Text>
              <Text className="text-xs font-medium text-olive">{categoryName}</Text>
              {departmentName ? (
                <>
                  <Text className="text-xs text-subtle">•</Text>
                  <Text className="text-xs text-muted">{departmentName}</Text>
                </>
              ) : null}
            </View>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5 flex-wrap justify-end">
          <PriorityBadge level={item.priority_level} score={item.priority_score} />
          <StatusBadge status={item.status} />
          <Pressable
            onPress={() => onOpenDetail(item.issue_id)}
            accessibilityRole="button"
            accessibilityLabel={t('community.viewDetails')}
            className="h-8 w-8 rounded-full items-center justify-center hover:bg-surface-subtle/70"
          >
            <CommunityIcon name="dots" size={16} color="#5A6661" />
          </Pressable>
        </View>
      </View>

      {/* Main Editorial Content */}
      <View className="mt-3.5">
        <Pressable
          onPress={() => onOpenDetail(item.issue_id)}
          accessibilityRole="button"
        >
          <Text
            className="text-lg font-bold text-foreground leading-snug"
            style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
          >
            {item.title}
          </Text>
        </Pressable>

        {item.description_preview ? (
          <Text className="text-sm text-muted mt-1.5 leading-relaxed" numberOfLines={3}>
            {item.description_preview}
          </Text>
        ) : null}

        {/* Location / Privacy Row */}
        {item.is_individual ? (
          <View className="mt-3 rounded-lg bg-warning-bg/80 border border-warning-border px-3 py-2">
            <Text className="text-xs text-warning">{t('nearby.privacyHidden')}</Text>
          </View>
        ) : item.location_name || item.locality || item.distance_meters !== null ? (
          <View className="mt-2.5 flex-row flex-wrap items-center gap-2">
            <View className="flex-row items-center gap-1 rounded-md bg-surface-subtle/75 px-2.5 py-1">
              <CommunityIcon name="pin" size={12} color="#286D67" />
              <Text className="text-xs font-medium text-foreground">
                {item.location_name || item.locality}
              </Text>
            </View>
            {item.distance_meters !== null ? (
              <Text className="text-xs font-semibold text-primary">
                {item.distance_meters < 10
                  ? t('duplicates.distanceVeryClose')
                  : t('duplicates.distanceMeters', {
                      meters: Math.round(item.distance_meters),
                    })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Rounded Issue Photograph */}
        {showThumbnail ? (
          <Pressable
            onPress={() => onOpenDetail(item.issue_id)}
            accessibilityRole="button"
            className="mt-3.5 overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle/40"
          >
            <Image
              source={{ uri: item.thumbnailUrl! }}
              accessibilityLabel={item.title}
              className="w-full h-56 sm:h-64"
              resizeMode="cover"
            />
          </Pressable>
        ) : null}
      </View>

      {/* Metadata Strip */}
      <View className="mt-3.5 flex-row flex-wrap items-center gap-3">
        <Text className="text-xs font-semibold text-foreground">
          {t('duplicates.supportersPlural', { count: item.supporter_count })}
        </Text>
        <Text className="text-xs text-muted">
          • {t('duplicates.peopleAffectedTotal', { count: item.total_people_affected })}
        </Text>
        <Text className="text-xs text-muted">
          • {t('community.urgencyTag', { level: urgencyLabel(item.urgency) })}
        </Text>
      </View>

      {/* Interaction Footer */}
      <View className="mt-3 pt-3 border-t border-border-subtle flex-row items-center justify-between gap-2 flex-wrap">
        <View className="flex-row items-center gap-2 flex-wrap">
          <Pressable
            onPress={() => onOpenDetail(item.issue_id)}
            accessibilityRole="button"
            className={`${
              Platform.OS === 'web' ? 'cs-comic-btn-sm' : ''
            } min-h-[36px] rounded-xl px-3 py-1.5 bg-surface-subtle/75 border border-border-subtle flex-row items-center gap-1.5 active:opacity-80`}
          >
            <Text className="text-xs font-semibold text-foreground">
              {t('community.viewDetails')}
            </Text>
            <CommunityIcon name="arrowRight" size={13} color="#5A6661" />
          </Pressable>

          {Platform.OS === 'web' ? (
            <Pressable
              onPress={() => void handleShare()}
              accessibilityRole="button"
              className="cs-comic-btn-sm min-h-[36px] rounded-xl px-3 py-1.5 border border-border-subtle bg-surface flex-row items-center gap-1.5 active:opacity-80"
            >
              <CommunityIcon name="share" size={13} color="#5A6661" />
              <Text className="text-xs font-medium text-muted">
                {shareNote ? t('community.shareCopied') : t('community.share')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Preserved Inline Support Flow */}
      <SupportIssuePanel
        issueId={item.issue_id}
        issueTitle={item.title}
        status={item.status}
        isOwnIssue={item.is_own_issue}
        alreadySupported={item.already_supported}
        peopleOptions={peopleOptions}
        actionLabel={t('nearby.supportAction')}
        onSupported={onSupported}
      />
    </View>
  );
}
