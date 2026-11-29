import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../ui';
import { CommunityIcon } from './CommunityIcon';
import type { CitizenCategory, CommunityFeedItem } from '../../lib/citizenApi';

interface CommunityRightSidebarProps {
  items: CommunityFeedItem[];
  totalCount: number;
  categories: CitizenCategory[];
  activeCategoryId: string;
  isHindi: boolean;
  onSelectCategory: (categoryId: string) => void;
  onOpenIssue: (issueId: string) => void;
  onOpenNearby: () => void;
}

export function CommunityRightSidebar({
  items,
  totalCount,
  categories,
  activeCategoryId,
  isHindi,
  onSelectCategory,
  onOpenIssue,
  onOpenNearby,
}: CommunityRightSidebarProps) {
  const { t } = useTranslation();

  // Compute live snapshot metrics strictly from actual feed records
  const resolvedCount = items.filter((i) => i.status === 'resolved').length;
  const activeCount = items.filter(
    (i) => i.status !== 'resolved' && i.status !== 'rejected'
  ).length;
  const supportersSum = items.reduce((acc, i) => acc + (i.supporter_count ?? 0), 0);

  // Nearby public non-individual issues with locality or distance
  const nearbyCandidates = items
    .filter((i) => !i.is_individual && (i.locality || i.location_name || i.distance_meters !== null))
    .slice(0, 3);

  // Highlight highest-supported / critical issues from loaded feed
  const highlights = [...items]
    .sort((a, b) => (b.supporter_count ?? 0) - (a.supporter_count ?? 0))
    .slice(0, 3);

  // Category counts present in loaded feed (preserving real database categories order)
  const countsByCategory = new Map<string, number>();
  for (const item of items) {
    countsByCategory.set(item.category_id, (countsByCategory.get(item.category_id) ?? 0) + 1);
  }
  const topCategories = categories.slice(0, 6);

  const glassClass = Platform.OS === 'web' ? 'cs-glass-card' : 'bg-surface';
  const darkGlassClass = Platform.OS === 'web' ? 'cs-dark-glass-card' : 'bg-[#1B2624]';
  const webBtnSmClass = Platform.OS === 'web' ? 'cs-comic-btn-sm' : '';

  return (
    <View className="gap-4">
      {/* 1. Contrasting Dark Charcoal-Teal Community Snapshot */}
      <View className={`rounded-3xl border border-[#2C3A37] p-4 ${darkGlassClass}`}>
        <Text className="text-xs font-bold uppercase tracking-wider text-[#65CFC6] mb-3">
          {t('community.snapshotTitle')}
        </Text>
        <View className="grid grid-cols-3 gap-2 flex-row">
          <View className="flex-1 rounded-2xl bg-[#212E2C] p-2.5 border border-[#2C3E3A]">
            <Text className="text-base font-bold text-[#FFFDF8]">
              {Math.max(totalCount, activeCount)}
            </Text>
            <Text className="text-[11px] text-[#A7B8B2] mt-0.5" numberOfLines={1}>
              {t('community.activeCount')}
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-[#212E2C] p-2.5 border border-[#2C3E3A]">
            <Text className="text-base font-bold text-[#65CFC6]">{resolvedCount}</Text>
            <Text className="text-[11px] text-[#A7B8B2] mt-0.5" numberOfLines={1}>
              {t('community.resolvedCount')}
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-[#212E2C] p-2.5 border border-[#2C3E3A]">
            <Text className="text-base font-bold text-[#F1D995]">{supportersSum}</Text>
            <Text className="text-[11px] text-[#A7B8B2] mt-0.5" numberOfLines={1}>
              {t('community.supportersTotal')}
            </Text>
          </View>
        </View>
      </View>

      {/* 2. Nearby Issues Panel */}
      <View className={`rounded-3xl ${glassClass} border border-border-subtle p-4`}>
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-xs font-bold uppercase tracking-wider text-olive">
            {t('community.nearbyPanelTitle')}
          </Text>
          <Pressable
            onPress={onOpenNearby}
            accessibilityRole="button"
            className={`${webBtnSmClass} rounded-xl px-2 py-0.5`}
          >
            <Text className="text-xs font-semibold text-primary">
              {t('community.openNearbyMap')}
            </Text>
          </Pressable>
        </View>

        {nearbyCandidates.length === 0 ? (
          <Text className="text-xs text-muted leading-relaxed">{t('community.nearbyEmpty')}</Text>
        ) : (
          <View className="gap-2.5">
            {nearbyCandidates.map((issue) => {
              const cat = categories.find((c) => c.id === issue.category_id);
              return (
                <Pressable
                  key={issue.issue_id}
                  onPress={() => onOpenIssue(issue.issue_id)}
                  accessibilityRole="button"
                  className="rounded-lg bg-surface-subtle/50 border border-border-subtle/70 p-2.5 active:opacity-85"
                >
                  <Text className="text-xs font-semibold text-foreground" numberOfLines={1}>
                    {issue.title}
                  </Text>
                  <View className="flex-row items-center justify-between gap-2 mt-1.5">
                    <Text className="text-[11px] text-muted flex-1" numberOfLines={1}>
                      {cat ? (isHindi ? cat.name_hi : cat.name_en) : ''}
                      {issue.locality ? ` · ${issue.locality}` : ''}
                    </Text>
                    <StatusBadge status={issue.status} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* 3. Trending Categories (from real categories table) */}
      {topCategories.length > 0 ? (
        <View className={`rounded-3xl ${glassClass} border border-border-subtle p-4`}>
          <Text className="text-xs font-bold uppercase tracking-wider text-olive mb-3">
            {t('community.trendingTitle')}
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {topCategories.map((cat) => {
              const isSelected = activeCategoryId === cat.id;
              const count = countsByCategory.get(cat.id) ?? 0;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => onSelectCategory(isSelected ? 'all' : cat.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  className={`rounded-lg px-2.5 py-1.5 border flex-row items-center gap-1.5 ${
                    isSelected
                      ? 'bg-olive border-olive'
                      : 'bg-surface-subtle/70 border-border-subtle'
                  }`}
                >
                  <Text
                    className={`text-xs font-medium ${
                      isSelected ? 'text-primary-foreground font-semibold' : 'text-foreground'
                    }`}
                  >
                    {isHindi ? cat.name_hi : cat.name_en}
                  </Text>
                  {count > 0 ? (
                    <Text
                      className={`text-[10px] font-bold ${
                        isSelected ? 'text-primary-foreground/85' : 'text-olive'
                      }`}
                    >
                      {count}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* 4. Community Highlights (top supported issues from active feed) */}
      <View className={`rounded-3xl ${glassClass} border border-border-subtle p-4`}>
        <View className="flex-row items-center gap-1.5 mb-3">
          <CommunityIcon name="sparkles" size={14} color="#73693D" />
          <Text className="text-xs font-bold uppercase tracking-wider text-olive">
            {t('community.highlightsTitle')}
          </Text>
        </View>

        {highlights.length === 0 ? (
          <Text className="text-xs text-muted leading-relaxed">
            {t('community.highlightsEmpty')}
          </Text>
        ) : (
          <View className="gap-2">
            {highlights.map((item) => (
              <Pressable
                key={item.issue_id}
                onPress={() => onOpenIssue(item.issue_id)}
                accessibilityRole="button"
                className="flex-row items-start justify-between gap-2 py-1.5 border-b border-border-subtle/70 last:border-b-0 active:opacity-80"
              >
                <Text className="text-xs font-medium text-foreground flex-1" numberOfLines={2}>
                  {item.title}
                </Text>
                <View className="rounded-md bg-olive-soft px-2 py-0.5 shrink-0">
                  <Text className="text-[10px] font-bold text-olive">
                    +{item.supporter_count}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
