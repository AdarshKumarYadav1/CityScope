import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CitizenShell } from '../components/CitizenShell';
import { IssuesMap } from '../components/IssuesMap';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  FormSection,
  LoadingState,
  OptionPicker,
  StatusBadge,
} from '../components/ui';
import {
  fetchCitizenMetadata,
  fetchNearbyIssues,
  type CitizenCategory,
  type CitizenCity,
  type NearbyIssueItem,
} from '../lib/citizenApi';
import { submitSupportReport } from '../lib/duplicates';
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
  const [radiusMeters, setRadiusMeters] = useState<number>(3000);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [categories, setCategories] = useState<CitizenCategory[]>([]);
  const [peopleOptions, setPeopleOptions] = useState<number[]>([1, 5, 10, 25, 50, 100]);
  const [tileUrl, setTileUrl] = useState('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  const [tileAttribution, setTileAttribution] = useState('© OpenStreetMap contributors');
  const [issues, setIssues] = useState<NearbyIssueItem[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const [supportingId, setSupportingId] = useState<string | null>(null);
  const [supportUrgency, setSupportUrgency] = useState<1 | 2 | 3 | null>(null);
  const [supportPeople, setSupportPeople] = useState<number | null>(null);
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadIssuesAt = useCallback(
    async (lat: number, lon: number, radius: number, catId: string) => {
      setLoading(true);
      setErrorKey(null);
      try {
        const res = await fetchNearbyIssues({
          latitude: lat,
          longitude: lon,
          radiusMeters: radius,
          categoryId: catId === 'all' ? null : catId,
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
        } else {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.granted) {
            const pos = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            lat = pos.coords.latitude;
            lon = pos.coords.longitude;
          }
        }
      } catch {
        // Keep city center fallback silently when browser/device denies GPS
      }

      setCenterLat(lat);
      setCenterLon(lon);
      await loadIssuesAt(lat, lon, radiusMeters, categoryFilter);
    },
    [loadIssuesAt, radiusMeters, categoryFilter]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const meta = await fetchCitizenMetadata();
        if (!active) return;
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

  async function handleConfirmSupport(issue: NearbyIssueItem) {
    if (submittingSupport || issue.already_supported || issue.is_own_issue) return;
    setSubmittingSupport(true);
    setSupportFeedback(null);
    try {
      const result = await submitSupportReport({
        issueId: issue.issue_id,
        urgency: supportUrgency,
        peopleAffected: supportPeople,
      });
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
      setSupportingId(null);
      setSupportFeedback({
        type: 'success',
        message: t('duplicates.supportSuccessMessage', { title: issue.title }),
      });
    } catch (err) {
      setSupportFeedback({
        type: 'error',
        message: t(mapSubmitError(err as { message?: string })),
      });
    } finally {
      setSubmittingSupport(false);
    }
  }

  function formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  }

  return (
    <CitizenShell
      activeRoute="Nearby"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('nearby.screenTitle')}
    >
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <View className="flex-1 min-w-[200px]">
          <Text className="text-2xl font-bold text-foreground">{t('nearby.screenTitle')}</Text>
          <Text className="text-sm text-muted mt-1">{t('nearby.subtitle')}</Text>
        </View>
        <Button
          label={t('nearby.useGps')}
          variant="secondary"
          onPress={() => void centerOnGps({ lat: centerLat, lon: centerLon })}
        />
      </View>

      {!backendReady ? (
        <Banner variant="warning" message={t('home.migrationNotice')} className="mb-4" />
      ) : null}

      {errorKey ? <Banner variant="error" message={t(errorKey)} className="mb-4" /> : null}
      {supportFeedback ? (
        <Banner variant={supportFeedback.type} message={supportFeedback.message} className="mb-4" />
      ) : null}

      <Card className="mb-4 p-4">
        <FormSection title={t('nearby.radiusLabel')} className="mb-3">
          <OptionPicker
            mode="chips"
            value={radiusMeters}
            onChange={(val) => {
              setRadiusMeters(val);
              void loadIssuesAt(centerLat, centerLon, val, categoryFilter);
            }}
            options={[
              { value: 1000, label: t('nearby.radiusKm', { km: 1 }) },
              { value: 3000, label: t('nearby.radiusKm', { km: 3 }) },
              { value: 5000, label: t('nearby.radiusKm', { km: 5 }) },
            ]}
          />
        </FormSection>

        <FormSection title={t('common.allCategories')} className="mb-0">
          <OptionPicker
            mode="modal"
            label={t('common.allCategories')}
            placeholder={t('common.allCategories')}
            closeLabel={t('common.close')}
            value={categoryFilter}
            onChange={(val) => {
              setCategoryFilter(val);
              void loadIssuesAt(centerLat, centerLon, radiusMeters, val);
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
      </Card>

      <View className="mb-4">
        <IssuesMap
          centerLat={centerLat}
          centerLon={centerLon}
          tileUrl={tileUrl}
          tileAttribution={tileAttribution}
          markers={markers}
          selectedIssueId={selectedIssueId}
          onSelectIssue={(id) => setSelectedIssueId(id)}
        />
      </View>

      {loading ? (
        <LoadingState message={t('nearby.loadingIssues')} />
      ) : issues.length === 0 ? (
        <EmptyState message={t('nearby.emptyState', { km: radiusMeters / 1000 })} />
      ) : (
        <View className="gap-3">
          {issues.map((issue) => {
            const cat = categoriesById.get(issue.category_id);
            const isOpen =
              issue.status === 'reported' ||
              issue.status === 'verified' ||
              issue.status === 'assigned' ||
              issue.status === 'in_progress';
            const isSelected = selectedIssueId === issue.issue_id;
            const isSupportingThis = supportingId === issue.issue_id;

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
                  <StatusBadge status={issue.status} />
                </View>

                <Text className="text-base font-bold text-foreground mt-2.5">{issue.title}</Text>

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

                {issue.is_own_issue ? (
                  <Banner variant="info" message={t('duplicates.ownIssueBadge')} className="mt-3" />
                ) : issue.already_supported ? (
                  <Banner
                    variant="success"
                    message={t('duplicates.alreadySupportedBadge')}
                    className="mt-3"
                  />
                ) : isOpen && isSupportingThis ? (
                  <View className="mt-3 rounded-md bg-background border border-border p-3.5">
                    <Text className="text-sm font-bold text-foreground mb-2">
                      {t('duplicates.supportPanelTitle')}
                    </Text>
                    <FormSection title={t('duplicates.optionalUrgencyLabel')} className="mb-2.5">
                      <OptionPicker
                        mode="chips"
                        value={supportUrgency}
                        onChange={(val) =>
                          setSupportUrgency((prev) => (prev === val ? null : val))
                        }
                        options={[
                          { value: 1 as const, label: t('report.urgencyLow') },
                          { value: 2 as const, label: t('report.urgencyMedium') },
                          { value: 3 as const, label: t('report.urgencyHigh') },
                        ]}
                      />
                    </FormSection>
                    <FormSection title={t('duplicates.optionalPeopleAffectedLabel')} className="mb-3">
                      <OptionPicker
                        mode="chips"
                        value={supportPeople}
                        onChange={(val) =>
                          setSupportPeople((prev) => (prev === val ? null : val))
                        }
                        options={peopleOptions.map((opt) => ({
                          value: opt,
                          label: String(opt),
                        }))}
                      />
                    </FormSection>
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Button
                          label={t('common.cancel')}
                          variant="secondary"
                          onPress={() => setSupportingId(null)}
                          disabled={submittingSupport}
                        />
                      </View>
                      <View className="flex-1">
                        <Button
                          label={
                            submittingSupport
                              ? t('duplicates.submittingSupport')
                              : t('duplicates.confirmSupport')
                          }
                          onPress={() => void handleConfirmSupport(issue)}
                          loading={submittingSupport}
                        />
                      </View>
                    </View>
                  </View>
                ) : isOpen ? (
                  <Button
                    label={t('nearby.supportAction')}
                    onPress={() => {
                      setSupportingId(issue.issue_id);
                      setSupportUrgency(null);
                      setSupportPeople(null);
                    }}
                    className="mt-3"
                  />
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </CitizenShell>
  );
}
