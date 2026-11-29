import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CitizenShell } from '../components/CitizenShell';
import { SupportIssuePanel } from '../components/SupportIssuePanel';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  FormSection,
  LoadingState,
  OptionPicker,
  PriorityBadge,
  StatusBadge,
  TextField,
} from '../components/ui';
import {
  fetchCitizenMetadata,
  fetchCommunityFeed,
  type CitizenCategory,
  type CitizenCity,
  type CitizenDepartment,
  type CommunityFeedFilter,
  type CommunityFeedItem,
  type CommunityFeedSort,
} from '../lib/citizenApi';
import type { IssueStatus } from '../lib/duplicates';
import { mapSubmitError } from '../lib/reportErrors';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Community'>;

const PAGE_SIZE = 12;

function getCityFallbackCenter(cities: CitizenCity[]): { lat: number; lon: number } {
  const first = cities[0];
  if (first?.center && Array.isArray(first.center.coordinates) && first.center.coordinates.length === 2) {
    return { lat: first.center.coordinates[1], lon: first.center.coordinates[0] };
  }
  return { lat: 23.2599, lon: 77.4126 };
}

export function CommunityFeedScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language === 'hi';

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(true);

  const [categories, setCategories] = useState<CitizenCategory[]>([]);
  const [departments, setDepartments] = useState<CitizenDepartment[]>([]);
  const [cities, setCities] = useState<CitizenCity[]>([]);
  const [peopleOptions, setPeopleOptions] = useState<number[]>([1, 5, 10, 25, 50, 100]);

  const [filter, setFilter] = useState<CommunityFeedFilter>('all');
  const [sort, setSort] = useState<CommunityFeedSort>('recent');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | IssueStatus>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [items, setItems] = useState<CommunityFeedItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const departmentsById = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );

  const resolveCoordsForNearby = useCallback(async (): Promise<{ lat: number; lon: number }> => {
    if (coords) return coords;
    const fallback = getCityFallbackCenter(cities);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 5000,
          });
        });
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(next);
        return next;
      }
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.granted) {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(next);
        return next;
      }
    } catch {
      // Fall back to active city center seamlessly
    }
    setCoords(fallback);
    return fallback;
  }, [coords, cities]);

  const loadFeed = useCallback(
    async (opts?: {
      append?: boolean;
      nextOffset?: number;
      nextFilter?: CommunityFeedFilter;
      nextSort?: CommunityFeedSort;
      nextCategory?: string;
      nextStatus?: 'all' | IssueStatus;
      nextSearch?: string;
    }) => {
      const append = Boolean(opts?.append);
      const offset = opts?.nextOffset ?? 0;
      const activeFilter = opts?.nextFilter ?? filter;
      const activeSort = opts?.nextSort ?? sort;
      const activeCat = opts?.nextCategory ?? categoryFilter;
      const activeStatus = opts?.nextStatus ?? statusFilter;
      const activeSearch = opts?.nextSearch ?? appliedSearch;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setErrorKey(null);

      try {
        let activeCoords = coords;
        if (activeFilter === 'nearby' || activeSort === 'nearby') {
          activeCoords = await resolveCoordsForNearby();
        }

        const res = await fetchCommunityFeed({
          filter: activeFilter,
          sort: activeSort,
          categoryId: activeCat === 'all' ? null : activeCat,
          status: activeStatus === 'all' ? null : activeStatus,
          search: activeSearch,
          latitude: activeCoords?.lat ?? null,
          longitude: activeCoords?.lon ?? null,
          radiusMeters: 5000,
          limit: PAGE_SIZE,
          offset,
        });

        setBackendReady(res.backendReady);
        setTotalCount(res.totalCount);
        setHasMore(res.hasMore);
        setItems((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((x) => x.issue_id));
          return [...prev, ...res.items.filter((x) => !seen.has(x.issue_id))];
        });
      } catch (err) {
        const mapped = mapSubmitError(err as { message?: string });
        setErrorKey(mapped === 'auth.unknownError' ? 'community.loadError' : mapped);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      filter,
      sort,
      categoryFilter,
      statusFilter,
      appliedSearch,
      coords,
      resolveCoordsForNearby,
    ]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const meta = await fetchCitizenMetadata();
        if (!active) return;
        setCategories(meta.categories);
        setDepartments(meta.departments);
        setCities(meta.cities);
        setPeopleOptions(meta.peopleAffectedOptions);

        const res = await fetchCommunityFeed({
          filter: 'all',
          sort: 'recent',
          limit: PAGE_SIZE,
          offset: 0,
        });
        if (!active) return;
        setItems(res.items);
        setTotalCount(res.totalCount);
        setHasMore(res.hasMore);
        setBackendReady(res.backendReady);
      } catch (err) {
        if (active) {
          const mapped = mapSubmitError(err as { message?: string });
          setErrorKey(mapped === 'auth.unknownError' ? 'community.loadError' : mapped);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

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

  function handleClearFilters() {
    setFilter('all');
    setSort('recent');
    setCategoryFilter('all');
    setStatusFilter('all');
    setSearchInput('');
    setAppliedSearch('');
    void loadFeed({
      append: false,
      nextOffset: 0,
      nextFilter: 'all',
      nextSort: 'recent',
      nextCategory: 'all',
      nextStatus: 'all',
      nextSearch: '',
    });
  }

  return (
    <CitizenShell
      activeRoute="Community"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('community.screenTitle')}
    >
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <View className="flex-1 min-w-[200px]">
          <Text
            className="text-2xl font-bold text-foreground"
            style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
          >
            {t('community.screenTitle')}
          </Text>
          <Text className="text-sm text-muted mt-1">{t('community.subtitle')}</Text>
        </View>
        <View className="flex-row items-center gap-2 flex-wrap">
          <Button
            label={t('common.refresh')}
            variant="secondary"
            onPress={() => void loadFeed({ append: false, nextOffset: 0 })}
          />
          <Button
            label={t('home.reportIssue')}
            onPress={() => navigation.navigate('Report')}
          />
        </View>
      </View>

      {!backendReady ? (
        <Banner variant="warning" message={t('community.migrationNotice')} className="mb-4" />
      ) : null}

      {feedback ? (
        <Banner variant={feedback.type} message={feedback.message} className="mb-4" />
      ) : null}

      {/* Filter & Search Bar */}
      <Card className="p-4 mb-4">
        <View className="flex-row items-end gap-2 flex-wrap mb-3">
          <View className="flex-1 min-w-[200px]">
            <TextField
              label={t('common.search')}
              placeholder={t('community.searchPlaceholder')}
              value={searchInput}
              onChangeText={setSearchInput}
              onSubmitEditing={() => {
                setAppliedSearch(searchInput);
                void loadFeed({ append: false, nextOffset: 0, nextSearch: searchInput });
              }}
            />
          </View>
          <Button
            label={t('common.search')}
            variant="secondary"
            onPress={() => {
              setAppliedSearch(searchInput);
              void loadFeed({ append: false, nextOffset: 0, nextSearch: searchInput });
            }}
          />
        </View>

        <FormSection title={t('community.filterLabel')} className="mb-3">
          <OptionPicker
            mode="chips"
            value={filter}
            onChange={(val) => {
              setFilter(val);
              void loadFeed({ append: false, nextOffset: 0, nextFilter: val });
            }}
            options={[
              { value: 'all' as const, label: t('community.filters.all') },
              { value: 'nearby' as const, label: t('community.filters.nearby') },
              { value: 'most_supported' as const, label: t('community.filters.mostSupported') },
              { value: 'recently_reported' as const, label: t('community.filters.recentlyReported') },
              { value: 'recently_updated' as const, label: t('community.filters.recentlyUpdated') },
              { value: 'high_urgency' as const, label: t('community.filters.highUrgency') },
              { value: 'resolved' as const, label: t('community.filters.resolved') },
            ]}
          />
        </FormSection>

        <FormSection title={t('community.sortLabel')} className="mb-3">
          <OptionPicker
            mode="chips"
            value={sort}
            onChange={(val) => {
              setSort(val);
              void loadFeed({ append: false, nextOffset: 0, nextSort: val });
            }}
            options={[
              { value: 'recent' as const, label: t('community.sortOptions.recent') },
              { value: 'highest_priority' as const, label: t('community.sortOptions.highestPriority') },
              { value: 'most_supported' as const, label: t('community.sortOptions.mostSupported') },
              { value: 'recently_updated' as const, label: t('community.sortOptions.recentlyUpdated') },
            ]}
          />
        </FormSection>

        <View className="flex-col md:flex-row gap-3">
          <View className="flex-1">
            <FormSection title={t('common.allCategories')} className="mb-0">
              <OptionPicker
                mode="modal"
                label={t('common.allCategories')}
                placeholder={t('common.allCategories')}
                closeLabel={t('common.close')}
                value={categoryFilter}
                onChange={(val) => {
                  setCategoryFilter(val);
                  void loadFeed({ append: false, nextOffset: 0, nextCategory: val });
                }}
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
                onChange={(val) => {
                  setStatusFilter(val);
                  void loadFeed({ append: false, nextOffset: 0, nextStatus: val });
                }}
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
      </Card>

      {errorKey ? (
        <Card className="p-4 mb-4">
          <Banner variant="error" message={t(errorKey)} className="mb-3" />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => void loadFeed({ append: false, nextOffset: 0 })}
          />
        </Card>
      ) : null}

      {loading ? (
        <LoadingState message={t('community.loadingFeed')} />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState message={t('community.emptyState')} />
          <View className="mt-4">
            <Button
              label={t('community.clearFilters')}
              variant="secondary"
              onPress={handleClearFilters}
            />
          </View>
        </Card>
      ) : (
        <View className="gap-3">
          {items.map((item) => {
            const cat = categoriesById.get(item.category_id);
            const dept = item.department_id ? departmentsById.get(item.department_id) : undefined;
            const showThumbnail = Boolean(item.thumbnailUrl && !item.is_individual);

            return (
              <Card key={item.issue_id} className="p-4">
                <View className="flex-row items-center justify-between gap-2 flex-wrap">
                  <View className="flex-row items-center gap-2 flex-wrap">
                    <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                      <Text className="text-xs font-medium text-muted">
                        {cat ? (isHindi ? cat.name_hi : cat.name_en) : '—'}
                      </Text>
                    </View>
                    {dept ? (
                      <View className="rounded-sm bg-surface-subtle border border-border-subtle px-2.5 py-1">
                        <Text className="text-xs font-medium text-foreground">
                          {isHindi ? dept.name_hi : dept.name_en}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View className="flex-row items-center gap-2 flex-wrap">
                    <PriorityBadge level={item.priority_level} score={item.priority_score} />
                    <StatusBadge status={item.status} />
                  </View>
                </View>

                <View className="flex-col md:flex-row gap-3 mt-3">
                  {showThumbnail ? (
                    <Image
                      source={{ uri: item.thumbnailUrl! }}
                      accessibilityLabel={item.title}
                      className="w-full md:w-36 h-40 md:h-28 rounded-md bg-background"
                      resizeMode="cover"
                    />
                  ) : null}

                  <View className="flex-1">
                    <Pressable
                      onPress={() => navigation.navigate('IssueDetail', { issueId: item.issue_id })}
                      accessibilityRole="button"
                    >
                      <Text
                        className="text-base font-bold text-foreground"
                        style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
                      >
                        {item.title}
                      </Text>
                    </Pressable>

                    {item.description_preview ? (
                      <Text className="text-sm text-muted mt-1" numberOfLines={2}>
                        {item.description_preview}
                      </Text>
                    ) : null}

                    <View className="flex-row flex-wrap items-center gap-2 mt-2">
                      <Text className="text-xs text-muted">{formatDate(item.created_at)}</Text>
                      <Text className="text-xs font-semibold text-foreground">
                        • {t('duplicates.supportersPlural', { count: item.supporter_count })}
                      </Text>
                      <Text className="text-xs text-muted">
                        • {t('duplicates.peopleAffectedTotal', { count: item.total_people_affected })}
                      </Text>
                      <Text className="text-xs text-muted">
                        • {t('community.urgencyTag', { level: urgencyLabel(item.urgency) })}
                      </Text>
                    </View>

                    {item.is_individual ? (
                      <View className="mt-2 rounded-md bg-warning-bg border border-warning-border px-3 py-1.5">
                        <Text className="text-xs text-warning">{t('nearby.privacyHidden')}</Text>
                      </View>
                    ) : item.location_name || item.locality || item.distance_meters !== null ? (
                      <View className="mt-2 flex-row flex-wrap items-center gap-2">
                        {item.distance_meters !== null ? (
                          <Text className="text-xs font-semibold text-primary">
                            {item.distance_meters < 10
                              ? t('duplicates.distanceVeryClose')
                              : t('duplicates.distanceMeters', {
                                  meters: Math.round(item.distance_meters),
                                })}
                          </Text>
                        ) : null}
                        {item.locality || item.location_name ? (
                          <Text className="text-xs text-muted">
                            {item.distance_meters !== null ? '• ' : ''}
                            {item.location_name || item.locality}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>

                <View className="flex-row flex-wrap items-center gap-2 mt-3">
                  <Button
                    label={t('community.viewDetails')}
                    variant="secondary"
                    onPress={() => navigation.navigate('IssueDetail', { issueId: item.issue_id })}
                  />
                </View>

                <SupportIssuePanel
                  issueId={item.issue_id}
                  issueTitle={item.title}
                  status={item.status}
                  isOwnIssue={item.is_own_issue}
                  alreadySupported={item.already_supported}
                  peopleOptions={peopleOptions}
                  actionLabel={t('nearby.supportAction')}
                  onSupported={(res, title) => {
                    setItems((prev) =>
                      prev.map((row) =>
                        row.issue_id === item.issue_id
                          ? {
                              ...row,
                              already_supported: true,
                              supporter_count: res.supporter_count,
                              report_count: res.report_count,
                              total_people_affected: res.total_people_affected,
                            }
                          : row
                      )
                    );
                    setFeedback({
                      type: 'success',
                      message: t('duplicates.supportSuccessMessage', { title }),
                    });
                  }}
                />
              </Card>
            );
          })}

          {/* Server Pagination Footer */}
          <Card className="p-4 mt-1 flex-row items-center justify-between gap-3 flex-wrap">
            <Text className="text-xs font-medium text-muted">
              {t('community.showingCount', { shown: items.length, total: Math.max(totalCount, items.length) })}
            </Text>
            {hasMore ? (
              <Button
                label={loadingMore ? t('community.loadingMore') : t('community.loadMore')}
                variant="secondary"
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => void loadFeed({ append: true, nextOffset: items.length })}
              />
            ) : (
              <Text className="text-xs text-subtle">{t('community.endOfFeed')}</Text>
            )}
          </Card>
        </View>
      )}
    </CitizenShell>
  );
}
