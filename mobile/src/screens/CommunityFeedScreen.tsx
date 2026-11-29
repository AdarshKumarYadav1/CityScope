import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { CitizenShell } from '../components/CitizenShell';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Banner, Button, Card, EmptyState, LoadingState } from '../components/ui';
import { CommunityIcon } from '../components/community/CommunityIcon';
import { CommunityRightSidebar } from '../components/community/CommunityRightSidebar';
import { FeedFilterBar } from '../components/community/FeedFilterBar';
import { IssueCard } from '../components/community/IssueCard';
import { PostComposer } from '../components/community/PostComposer';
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
  if (
    first?.center &&
    Array.isArray(first.center.coordinates) &&
    first.center.coordinates.length === 2
  ) {
    return { lat: first.center.coordinates[1], lon: first.center.coordinates[0] };
  }
  return { lat: 23.2599, lon: 77.4126 };
}

export function CommunityFeedScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { profile, session } = useAuth();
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

  const displayName = profile?.full_name || session?.user.email || t('common.citizen');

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

  const rightSidebar = (
    <CommunityRightSidebar
      items={items}
      totalCount={totalCount}
      categories={categories}
      activeCategoryId={categoryFilter}
      isHindi={isHindi}
      onSelectCategory={(nextCat) => {
        setCategoryFilter(nextCat);
        void loadFeed({ append: false, nextOffset: 0, nextCategory: nextCat });
      }}
      onOpenIssue={(issueId) => navigation.navigate('IssueDetail', { issueId })}
      onOpenNearby={() => navigation.navigate('Nearby')}
    />
  );

  return (
    <CitizenShell
      activeRoute="Community"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('community.screenTitle')}
      rightSidebar={rightSidebar}
    >
      {/* Compact native top strip when not on web desktop */}
      {Platform.OS !== 'web' ? (
        <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
          <View className="flex-1 min-w-[140px]">
            <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
              {displayName}
            </Text>
            <Text className="text-xs text-muted">{t('home.portalTitle')}</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => navigation.navigate('Home')}
              accessibilityRole="button"
              className="px-2.5 py-1.5 rounded-md border border-border-subtle bg-surface"
            >
              <Text className="text-xs font-semibold text-foreground">{t('home.navDashboard')}</Text>
            </Pressable>
            <LanguageSwitcher />
          </View>
        </View>
      ) : null}

      {/* Minimal Editorial Page Heading */}
      <View className="flex-row items-start justify-between gap-3 mb-4 flex-wrap">
        <View className="flex-1 min-w-[200px]">
          <Text
            className="text-2xl font-bold text-foreground tracking-tight"
            style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
          >
            {t('community.screenTitle')}
          </Text>
          <Text className="text-sm text-muted mt-1">{t('community.subtitle')}</Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => void loadFeed({ append: false, nextOffset: 0 })}
            accessibilityRole="button"
            className="min-h-[40px] rounded-xl border border-border-subtle bg-surface px-3.5 py-2 flex-row items-center gap-1.5 active:opacity-80"
          >
            <CommunityIcon name="refresh" size={14} color="#5A6661" />
            <Text className="text-xs font-semibold text-foreground">{t('common.refresh')}</Text>
          </Pressable>
          <Button
            label={t('home.reportIssue')}
            onPress={() => navigation.navigate('Report')}
          />
        </View>
      </View>

      {/* Prominent Dribbble / LinkedIn Post Composer */}
      <PostComposer
        userName={displayName}
        onStartReport={() => navigation.navigate('Report')}
      />

      {!backendReady ? (
        <Banner variant="warning" message={t('community.migrationNotice')} className="mb-4" />
      ) : null}

      {feedback ? (
        <Banner variant={feedback.type} message={feedback.message} className="mb-4" />
      ) : null}

      {/* Compact Organized Search & Filter Strip */}
      <FeedFilterBar
        searchInput={searchInput}
        onChangeSearchInput={setSearchInput}
        onSubmitSearch={() => {
          setAppliedSearch(searchInput);
          void loadFeed({ append: false, nextOffset: 0, nextSearch: searchInput });
        }}
        filter={filter}
        onChangeFilter={(val) => {
          setFilter(val);
          void loadFeed({ append: false, nextOffset: 0, nextFilter: val });
        }}
        sort={sort}
        onChangeSort={(val) => {
          setSort(val);
          void loadFeed({ append: false, nextOffset: 0, nextSort: val });
        }}
        categoryFilter={categoryFilter}
        onChangeCategoryFilter={(val) => {
          setCategoryFilter(val);
          void loadFeed({ append: false, nextOffset: 0, nextCategory: val });
        }}
        statusFilter={statusFilter}
        onChangeStatusFilter={(val) => {
          setStatusFilter(val);
          void loadFeed({ append: false, nextOffset: 0, nextStatus: val });
        }}
        categories={categories}
        isHindi={isHindi}
      />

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
        <View className="gap-4">
          {items.map((item) => (
            <IssueCard
              key={item.issue_id}
              item={item}
              category={categoriesById.get(item.category_id)}
              department={item.department_id ? departmentsById.get(item.department_id) : undefined}
              currentUserName={displayName}
              peopleOptions={peopleOptions}
              isHindi={isHindi}
              onOpenDetail={(issueId) => navigation.navigate('IssueDetail', { issueId })}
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
          ))}

          {/* Server Pagination Footer */}
          <Card className="p-4 flex-row items-center justify-between gap-3 flex-wrap">
            <Text className="text-xs font-medium text-muted">
              {t('community.showingCount', {
                shown: items.length,
                total: Math.max(totalCount, items.length),
              })}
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
