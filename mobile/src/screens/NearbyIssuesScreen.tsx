import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CitizenShell } from '../components/CitizenShell';
import { IssuesMap } from '../components/IssuesMap';
import { LocationPickerMap } from '../components/LocationPickerMap';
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
} from '../components/ui';
import {
  fetchCitizenMetadata,
  fetchNearbyIssuesFiltered,
  type CitizenCategory,
  type CitizenCity,
  type NearbyIssueItem,
} from '../lib/citizenApi';
import type { IssueStatus } from '../lib/duplicates';
import { mapSubmitError } from '../lib/reportErrors';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Nearby'>;

function getCityCenter(city: CitizenCity | undefined): { lat: number; lon: number } {
  if (city?.center && Array.isArray(city.center.coordinates) && city.center.coordinates.length === 2) {
    return { lat: city.center.coordinates[1], lon: city.center.coordinates[0] };
  }
  return { lat: 23.2599, lon: 77.4126 };
}

export function NearbyIssuesScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language === 'hi';

  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(true);

  const [centerLat, setCenterLat] = useState<number>(23.2599);
  const [centerLon, setCenterLon] = useState<number>(77.4126);
  const [gpsDeniedNotice, setGpsDeniedNotice] = useState(false);
  const [pickingLocation, setPickingLocation] = useState(false);

  const [radiusMeters, setRadiusMeters] = useState<number>(3000);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | IssueStatus>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [recentDaysFilter, setRecentDaysFilter] = useState<'all' | 7 | 30>('all');
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');

  const [cities, setCities] = useState<CitizenCity[]>([]);
  const [categories, setCategories] = useState<CitizenCategory[]>([]);
  const [peopleOptions, setPeopleOptions] = useState<number[]>([1, 5, 10, 25, 50, 100]);
  const [tileUrl, setTileUrl] = useState('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  const [tileAttribution, setTileAttribution] = useState('© OpenStreetMap contributors');
  const [issues, setIssues] = useState<NearbyIssueItem[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadIssuesAt = useCallback(
    async (params: {
      lat: number;
      lon: number;
      radius: number;
      catId: string;
      status: 'all' | IssueStatus;
      urgency: 'all' | 1 | 2 | 3;
      recentDays: 'all' | 7 | 30;
    }) => {
      setLoading(true);
      setErrorKey(null);
      try {
        const res = await fetchNearbyIssuesFiltered({
          latitude: params.lat,
          longitude: params.lon,
          radiusMeters: params.radius,
          categoryId: params.catId === 'all' ? null : params.catId,
          status: params.status === 'all' ? null : params.status,
          urgency: params.urgency === 'all' ? null : params.urgency,
          recentDays: params.recentDays === 'all' ? null : params.recentDays,
        });
        setIssues(res.items);
        setBackendReady(res.backendReady);
      } catch (err) {
        const mapped = mapSubmitError(err as { message?: string });
        setErrorKey(mapped === 'report.outsideCityError' ? 'nearby.outsideCityBanner' : mapped);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const centerOnGps = useCallback(
    async (fallbackCenter: { lat: number; lon: number }) => {
      let lat = fallbackCenter.lat;
      let lon = fallbackCenter.lon;
      let granted = false;

      try {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 6000,
            });
          });
          lat = pos.coords.latitude;
          lon = pos.coords.longitude;
          granted = true;
        } else {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.granted) {
            const pos = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            lat = pos.coords.latitude;
            lon = pos.coords.longitude;
            granted = true;
          }
        }
      } catch {
        granted = false;
      }

      setGpsDeniedNotice(!granted);
      setCenterLat(lat);
      setCenterLon(lon);
      await loadIssuesAt({
        lat,
        lon,
        radius: radiusMeters,
        catId: categoryFilter,
        status: statusFilter,
        urgency: urgencyFilter,
        recentDays: recentDaysFilter,
      });
    },
    [loadIssuesAt, radiusMeters, categoryFilter, statusFilter, urgencyFilter, recentDaysFilter]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const meta = await fetchCitizenMetadata();
        if (!active) return;
        setCities(meta.cities);
        setCategories(meta.categories);
        setPeopleOptions(meta.peopleAffectedOptions);
        setTileUrl(meta.tileUrl);
        setTileAttribution(meta.tileAttribution);
        const fallback = getCityCenter(meta.cities[0]);
        await centerOnGps(fallback);
      } catch {
        if (active) {
          setErrorKey('auth.networkError');
          setLoading(false);
        }
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const selectedIssue = useMemo(
    () => (selectedIssueId ? issues.find((i) => i.issue_id === selectedIssueId) ?? null : null),
    [issues, selectedIssueId]
  );

  const markers = useMemo(
    () =>
      issues
        .filter((i) => i.latitude !== null && i.longitude !== null)
        .map((i) => {
          const cat = categoriesById.get(i.category_id);
          return {
            id: i.issue_id,
            title: i.title,
            latitude: i.latitude!,
            longitude: i.longitude!,
            status: i.status,
            categoryLabel: cat ? (isHindi ? cat.name_hi : cat.name_en) : '',
            supporterCount: i.supporter_count,
            isIndividual: i.is_individual,
            privacyNoticeLabel: t('nearby.privacyHidden'),
          };
        }),
    [issues, categoriesById, isHindi, t]
  );

  function formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  }

  function applyLocation(lat: number, lon: number) {
    setCenterLat(lat);
    setCenterLon(lon);
    void loadIssuesAt({
      lat,
      lon,
      radius: radiusMeters,
      catId: categoryFilter,
      status: statusFilter,
      urgency: urgencyFilter,
      recentDays: recentDaysFilter,
    });
  }

  return (
    <CitizenShell
      activeRoute="Nearby"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('nearby.screenTitle')}
    >
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <View className="flex-1 min-w-[200px]">
          <Text
            className="text-2xl font-bold text-foreground"
            style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
          >
            {t('nearby.screenTitle')}
          </Text>
          <Text className="text-sm text-muted mt-1">{t('nearby.subtitle')}</Text>
        </View>
        <View className="flex-row items-center gap-2 flex-wrap">
          <Button
            label={t('nearby.useGps')}
            variant="secondary"
            onPress={() => void centerOnGps({ lat: centerLat, lon: centerLon })}
          />
          <Button
            label={pickingLocation ? t('nearby.donePicking') : t('nearby.pickManualLocation')}
            variant="secondary"
            onPress={() => setPickingLocation((prev) => !prev)}
          />
        </View>
      </View>

      {gpsDeniedNotice ? (
        <Banner variant="info" message={t('nearby.gpsDeniedHint')} className="mb-4" />
      ) : null}

      {!backendReady ? (
        <Banner variant="warning" message={t('home.migrationNotice')} className="mb-4" />
      ) : null}

      {errorKey ? (
        <Card className="p-4 mb-4">
          <Banner variant="error" message={t(errorKey)} className="mb-2" />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => applyLocation(centerLat, centerLon)}
          />
        </Card>
      ) : null}

      {supportFeedback ? (
        <Banner variant={supportFeedback.type} message={supportFeedback.message} className="mb-4" />
      ) : null}

      {/* Manual Location Picker Fallback */}
      {pickingLocation ? (
        <Card className="mb-4 p-4">
          <Text className="text-sm font-bold text-foreground mb-1">
            {t('nearby.manualLocationTitle')}
          </Text>
          <Text className="text-xs text-muted mb-3">{t('nearby.manualLocationHint')}</Text>

          {cities.length > 0 ? (
            <View className="flex-row flex-wrap gap-2 mb-3">
              {cities.map((city) => {
                const center = getCityCenter(city);
                return (
                  <Button
                    key={city.id}
                    label={isHindi ? city.name_hi : city.name_en}
                    variant="secondary"
                    onPress={() => applyLocation(center.lat, center.lon)}
                  />
                );
              })}
            </View>
          ) : null}

          <LocationPickerMap
            latitude={centerLat}
            longitude={centerLon}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            onPinSettled={(lat, lon) => applyLocation(lat, lon)}
          />
        </Card>
      ) : null}

      {/* Radius, Category, Status, Urgency, Timeframe Filters */}
      <Card className="mb-4 p-4">
        <FormSection title={t('nearby.radiusLabel')} className="mb-3">
          <OptionPicker
            mode="chips"
            value={radiusMeters}
            onChange={(val) => {
              setRadiusMeters(val);
              void loadIssuesAt({
                lat: centerLat,
                lon: centerLon,
                radius: val,
                catId: categoryFilter,
                status: statusFilter,
                urgency: urgencyFilter,
                recentDays: recentDaysFilter,
              });
            }}
            options={[
              { value: 500, label: t('nearby.radiusMetersShort', { m: 500 }) },
              { value: 1000, label: t('nearby.radiusKm', { km: 1 }) },
              { value: 3000, label: t('nearby.radiusKm', { km: 3 }) },
              { value: 5000, label: t('nearby.radiusKm', { km: 5 }) },
              { value: 10000, label: t('nearby.radiusKm', { km: 10 }) },
            ]}
          />
        </FormSection>

        <View className="flex-col md:flex-row gap-3 mb-3">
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
                  void loadIssuesAt({
                    lat: centerLat,
                    lon: centerLon,
                    radius: radiusMeters,
                    catId: val,
                    status: statusFilter,
                    urgency: urgencyFilter,
                    recentDays: recentDaysFilter,
                  });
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
            <FormSection title={t('nearby.timeframeLabel')} className="mb-0">
              <OptionPicker
                mode="chips"
                value={recentDaysFilter}
                onChange={(val) => {
                  setRecentDaysFilter(val);
                  void loadIssuesAt({
                    lat: centerLat,
                    lon: centerLon,
                    radius: radiusMeters,
                    catId: categoryFilter,
                    status: statusFilter,
                    urgency: urgencyFilter,
                    recentDays: val,
                  });
                }}
                options={[
                  { value: 'all' as const, label: t('nearby.timeframeAll') },
                  { value: 7 as const, label: t('nearby.timeframe7d') },
                  { value: 30 as const, label: t('nearby.timeframe30d') },
                ]}
              />
            </FormSection>
          </View>
        </View>

        <FormSection title={t('common.allStatuses')} className="mb-3">
          <OptionPicker
            mode="chips"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              void loadIssuesAt({
                lat: centerLat,
                lon: centerLon,
                radius: radiusMeters,
                catId: categoryFilter,
                status: val,
                urgency: urgencyFilter,
                recentDays: recentDaysFilter,
              });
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

        <FormSection title={t('report.urgencyLabel')} className="mb-0">
          <OptionPicker
            mode="chips"
            value={urgencyFilter}
            onChange={(val) => {
              setUrgencyFilter(val);
              void loadIssuesAt({
                lat: centerLat,
                lon: centerLon,
                radius: radiusMeters,
                catId: categoryFilter,
                status: statusFilter,
                urgency: val,
                recentDays: recentDaysFilter,
              });
            }}
            options={[
              { value: 'all' as const, label: t('nearby.allUrgencies') },
              { value: 3 as const, label: t('report.urgencyHigh') },
              { value: 2 as const, label: t('report.urgencyMedium') },
              { value: 1 as const, label: t('report.urgencyLow') },
            ]}
          />
        </FormSection>
      </Card>

      {/* View Mode Switcher */}
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <Text className="text-xs font-semibold text-muted">
          {t('nearby.resultsSummary', {
            count: issues.length,
            center: `${centerLat.toFixed(4)}, ${centerLon.toFixed(4)}`,
          })}
        </Text>
        <OptionPicker
          mode="chips"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'both' as const, label: t('nearby.viewBoth') },
            { value: 'map' as const, label: t('nearby.viewMap') },
            { value: 'list' as const, label: t('nearby.viewList') },
          ]}
        />
      </View>

      {/* Map View */}
      {viewMode === 'both' || viewMode === 'map' ? (
        <View className="mb-4 gap-3">
          <IssuesMap
            centerLat={centerLat}
            centerLon={centerLon}
            tileUrl={tileUrl}
            tileAttribution={tileAttribution}
            markers={markers}
            selectedIssueId={selectedIssueId}
            onSelectIssue={(id) => setSelectedIssueId(id)}
          />

          {selectedIssue ? (
            <Card className="p-4 border-primary">
              <View className="flex-row items-center justify-between gap-2 flex-wrap">
                <Text className="text-xs font-semibold text-primary">
                  {t('nearby.selectedMarkerTitle')}
                </Text>
                <View className="flex-row items-center gap-2">
                  <PriorityBadge
                    level={selectedIssue.priority_level}
                    score={selectedIssue.priority_score}
                  />
                  <StatusBadge status={selectedIssue.status} />
                </View>
              </View>
              <Text className="text-base font-bold text-foreground mt-2">{selectedIssue.title}</Text>
              <View className="flex-row flex-wrap items-center gap-2 mt-1.5">
                {!selectedIssue.is_individual && selectedIssue.distance_meters !== null ? (
                  <Text className="text-xs font-semibold text-foreground">
                    {selectedIssue.distance_meters < 10
                      ? t('duplicates.distanceVeryClose')
                      : t('duplicates.distanceMeters', {
                          meters: Math.round(selectedIssue.distance_meters),
                        })}
                  </Text>
                ) : null}
                <Text className="text-xs text-muted">
                  • {t('duplicates.supportersPlural', { count: selectedIssue.supporter_count })}
                </Text>
              </View>
              <View className="flex-row gap-2 mt-3">
                <Button
                  label={t('community.viewDetails')}
                  variant="secondary"
                  onPress={() =>
                    navigation.navigate('IssueDetail', { issueId: selectedIssue.issue_id })
                  }
                />
              </View>
            </Card>
          ) : null}
        </View>
      ) : null}

      {/* List View */}
      {viewMode === 'both' || viewMode === 'list' ? (
        loading ? (
          <LoadingState message={t('nearby.loadingIssues')} />
        ) : issues.length === 0 ? (
          <EmptyState
            message={t('nearby.emptyState', {
              km: radiusMeters >= 1000 ? radiusMeters / 1000 : radiusMeters / 1000,
            })}
          />
        ) : (
          <View className="gap-3">
            {issues.map((issue) => {
              const cat = categoriesById.get(issue.category_id);
              const isSelected = selectedIssueId === issue.issue_id;

              return (
                <Card
                  key={issue.issue_id}
                  className={`p-4 ${isSelected ? 'border-primary' : ''}`}
                >
                  <View className="flex-row items-center justify-between gap-2 flex-wrap">
                    <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                      <Text className="text-xs font-medium text-muted">
                        {cat ? (isHindi ? cat.name_hi : cat.name_en) : '—'}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2 flex-wrap">
                      <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                      <StatusBadge status={issue.status} />
                    </View>
                  </View>

                  <Pressable
                    onPress={() => navigation.navigate('IssueDetail', { issueId: issue.issue_id })}
                    accessibilityRole="button"
                  >
                    <Text className="text-base font-bold text-foreground mt-2.5">
                      {issue.title}
                    </Text>
                  </Pressable>

                  <View className="flex-row flex-wrap items-center gap-2 mt-2">
                    <Text className="text-xs text-muted">{formatDate(issue.created_at)}</Text>
                    <Text className="text-xs font-semibold text-foreground">
                      • {t('duplicates.supportersPlural', { count: issue.supporter_count })}
                    </Text>
                    <Text className="text-xs text-muted">
                      • {t('duplicates.peopleAffectedTotal', { count: issue.total_people_affected })}
                    </Text>
                  </View>

                  {issue.is_individual ? (
                    <View className="mt-2.5 rounded-md bg-warning-bg border border-warning-border px-3 py-2">
                      <Text className="text-xs text-warning">{t('nearby.privacyHidden')}</Text>
                    </View>
                  ) : (
                    <View className="mt-2 flex-row flex-wrap items-center gap-2">
                      {issue.distance_meters !== null ? (
                        <Text className="text-xs font-medium text-foreground">
                          {issue.distance_meters < 10
                            ? t('duplicates.distanceVeryClose')
                            : t('duplicates.distanceMeters', {
                                meters: Math.round(issue.distance_meters),
                              })}
                        </Text>
                      ) : null}
                      {issue.locality ? (
                        <Text className="text-xs text-muted">• {issue.locality}</Text>
                      ) : null}
                    </View>
                  )}

                  <View className="flex-row flex-wrap items-center gap-2 mt-3">
                    <Button
                      label={t('community.viewDetails')}
                      variant="secondary"
                      onPress={() =>
                        navigation.navigate('IssueDetail', { issueId: issue.issue_id })
                      }
                    />
                  </View>

                  <SupportIssuePanel
                    issueId={issue.issue_id}
                    issueTitle={issue.title}
                    status={issue.status}
                    isOwnIssue={issue.is_own_issue}
                    alreadySupported={issue.already_supported}
                    peopleOptions={peopleOptions}
                    actionLabel={t('nearby.supportAction')}
                    onSupported={(result, title) => {
                      setIssues((prev) =>
                        prev.map((row) =>
                          row.issue_id === issue.issue_id
                            ? {
                                ...row,
                                already_supported: true,
                                supporter_count: result.supporter_count,
                                report_count: result.report_count,
                                total_people_affected: result.total_people_affected,
                              }
                            : row
                        )
                      );
                      setSupportFeedback({
                        type: 'success',
                        message: t('duplicates.supportSuccessMessage', { title }),
                      });
                    }}
                  />
                </Card>
              );
            })}
          </View>
        )
      ) : null}
    </CitizenShell>
  );
}
