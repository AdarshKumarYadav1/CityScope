import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormSection, OptionPicker, TextField } from '../ui';
import { CommunityIcon } from './CommunityIcon';
import type { CitizenCategory, CommunityFeedFilter, CommunityFeedSort } from '../../lib/citizenApi';
import type { IssueStatus } from '../../lib/duplicates';

interface FeedFilterBarProps {
  searchInput: string;
  onChangeSearchInput: (text: string) => void;
  onSubmitSearch: () => void;
  filter: CommunityFeedFilter;
  onChangeFilter: (next: CommunityFeedFilter) => void;
  sort: CommunityFeedSort;
  onChangeSort: (next: CommunityFeedSort) => void;
  categoryFilter: string;
  onChangeCategoryFilter: (next: string) => void;
  statusFilter: 'all' | IssueStatus;
  onChangeStatusFilter: (next: 'all' | IssueStatus) => void;
  categories: CitizenCategory[];
  isHindi: boolean;
}

export function FeedFilterBar({
  searchInput,
  onChangeSearchInput,
  onSubmitSearch,
  filter,
  onChangeFilter,
  sort,
  onChangeSort,
  categoryFilter,
  onChangeCategoryFilter,
  statusFilter,
  onChangeStatusFilter,
  categories,
  isHindi,
}: FeedFilterBarProps) {
  const { t } = useTranslation();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const filterChips: Array<{ value: CommunityFeedFilter; label: string }> = [
    { value: 'all', label: t('community.filters.all') },
    { value: 'nearby', label: t('community.filters.nearby') },
    { value: 'most_supported', label: t('community.filters.mostSupported') },
    { value: 'recently_reported', label: t('community.filters.recentlyReported') },
    { value: 'recently_updated', label: t('community.filters.recentlyUpdated') },
    { value: 'high_urgency', label: t('community.filters.highUrgency') },
    { value: 'resolved', label: t('community.filters.resolved') },
  ];

  const sortOptions: Array<{ value: CommunityFeedSort; label: string }> = [
    { value: 'recent', label: t('community.sortOptions.recent') },
    { value: 'highest_priority', label: t('community.sortOptions.highestPriority') },
    { value: 'most_supported', label: t('community.sortOptions.mostSupported') },
    { value: 'recently_updated', label: t('community.sortOptions.recentlyUpdated') },
  ];

  const hasSecondaryActive = categoryFilter !== 'all' || statusFilter !== 'all';

  return (
    <View
      className={`rounded-3xl ${
        Platform.OS === 'web' ? 'cs-glass-card' : 'bg-surface'
      } border border-border-subtle p-4 mb-4`}
    >
      {/* Compact Search Input */}
      <View className="flex-row items-center gap-2 mb-3">
        <View className="flex-1">
          <TextField
            label={t('common.search')}
            placeholder={t('community.searchPlaceholder')}
            value={searchInput}
            onChangeText={onChangeSearchInput}
            onSubmitEditing={onSubmitSearch}
            rightAccessory={
              <Pressable
                onPress={onSubmitSearch}
                accessibilityRole="button"
                accessibilityLabel={t('common.search')}
                className="min-h-[34px] px-2.5 rounded-md bg-olive-soft items-center justify-center active:opacity-80"
              >
                <Text className="text-xs font-semibold text-olive">{t('common.search')}</Text>
              </Pressable>
            }
          />
        </View>
      </View>

      {/* Primary Filter Chips (horizontally scrollable on small screens, wrap nicely on desktop) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="flex-row items-center gap-2 pb-2"
      >
        {filterChips.map((chip) => {
          const active = filter === chip.value;
          return (
            <Pressable
              key={chip.value}
              onPress={() => onChangeFilter(chip.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={`min-h-[36px] rounded-full px-3.5 py-1.5 border justify-center ${
                active
                  ? 'bg-olive border-olive'
                  : 'bg-surface-subtle/60 border-border-subtle'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  active ? 'text-primary-foreground' : 'text-foreground'
                }`}
              >
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Compact Sort + Collapsible Category & Status Row */}
      <View className="mt-2 pt-2.5 border-t border-border-subtle flex-row items-center justify-between gap-2 flex-wrap">
        <View className="flex-row items-center gap-1.5 flex-wrap flex-1">
          <Text className="text-xs font-semibold text-subtle mr-1">{t('community.sortLabel')}:</Text>
          {sortOptions.map((opt) => {
            const active = sort === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => onChangeSort(opt.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={`min-h-[32px] rounded-md px-2.5 py-1 justify-center border ${
                  active
                    ? 'bg-olive-soft border-olive-border'
                    : 'bg-transparent border-transparent'
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    active ? 'text-olive font-semibold' : 'text-muted'
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setAdvancedOpen((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: advancedOpen }}
          className={`min-h-[34px] rounded-lg px-3 py-1.5 border flex-row items-center gap-1.5 ${
            advancedOpen || hasSecondaryActive
              ? 'bg-olive-soft border-olive-border'
              : 'bg-surface border-border-subtle'
          }`}
        >
          <CommunityIcon name="sliders" size={13} color="#73693D" />
          <Text className="text-xs font-semibold text-foreground">
            {advancedOpen ? t('community.hideFilters') : t('community.moreFilters')}
          </Text>
        </Pressable>
      </View>

      {/* Collapsible Secondary Category & Status Filters */}
      {advancedOpen ? (
        <View className="mt-3 pt-3 border-t border-border-subtle flex-col md:flex-row gap-3">
          <View className="flex-1">
            <FormSection title={t('common.allCategories')} className="mb-0">
              <OptionPicker
                mode="modal"
                label={t('common.allCategories')}
                placeholder={t('common.allCategories')}
                closeLabel={t('common.close')}
                value={categoryFilter}
                onChange={onChangeCategoryFilter}
                options={[
                  { value: 'all', label: t('common.allCategories') },
                  ...categories.map((c) => ({
                    value: c.id,
                    label: isHindi ? c.name_hi : c.name_en,
                  })),
                ]}
              />
            </FormSection>
          </View>

          <View className="flex-1">
            <FormSection title={t('common.allStatuses')} className="mb-0">
              <OptionPicker
                mode="chips"
                value={statusFilter}
                onChange={onChangeStatusFilter}
                options={[
                  { value: 'all' as const, label: t('common.allStatuses') },
                  { value: 'reported' as const, label: t('status.reported') },
                  { value: 'verified' as const, label: t('status.verified') },
                  { value: 'assigned' as const, label: t('status.assigned') },
                  { value: 'in_progress' as const, label: t('status.in_progress') },
                  { value: 'resolved' as const, label: t('status.resolved') },
                ]}
              />
            </FormSection>
          </View>
        </View>
      ) : null}
    </View>
  );
}
