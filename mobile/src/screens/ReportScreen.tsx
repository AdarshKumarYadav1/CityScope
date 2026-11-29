import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { CitizenShell } from '../components/CitizenShell';
import { LocationPickerMap } from '../components/LocationPickerMap';
import { SimilarIssuesModal, type SimilarCategoryInfo } from '../components/SimilarIssuesModal';
import { pickFileFromBrowser } from '../lib/webFilePicker';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  FormSection,
  LoadingState,
  OptionPicker,
  TextField,
} from '../components/ui';
import {
  compressPhotoWithinLimit,
  getFileSizeBytes,
  uploadIssueMedia,
  validateVideoAgainstLimits,
  type SelectedMedia,
} from '../lib/mediaHelper';
import {
  findSimilarIssues,
  submitNewIssueReport,
  type SimilarIssueMatch,
} from '../lib/duplicates';
import {
  mapDuplicateCheckError,
  mapSubmitError,
  validateReportForm,
  type MediaLimits,
  type ReportLimits,
} from '../lib/reportErrors';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Report'>;

interface CategoryRow {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  is_individual: boolean;
  sort_order: number;
}

interface CityRow {
  id: string;
  name_en: string;
  name_hi: string;
  center: { type: string; coordinates: [number, number] } | null;
  bounds_south: number | null;
  bounds_west: number | null;
  bounds_north: number | null;
  bounds_east: number | null;
}

interface LoadedConfig {
  categories: CategoryRow[];
  cities: CityRow[];
  reportLimits: ReportLimits;
  mediaLimits: MediaLimits;
  peopleAffectedOptions: number[];
  mapTileUrl: string;
  mapTileAttribution: string;
}

function getCityCenter(city: CityRow): { lat: number; lon: number } | null {
  if (city.center && Array.isArray(city.center.coordinates) && city.center.coordinates.length === 2) {
    return { lat: city.center.coordinates[1], lon: city.center.coordinates[0] };
  }
  if (
    city.bounds_south !== null &&
    city.bounds_north !== null &&
    city.bounds_west !== null &&
    city.bounds_east !== null
  ) {
    return {
      lat: (city.bounds_south + city.bounds_north) / 2,
      lon: (city.bounds_west + city.bounds_east) / 2,
    };
  }
  return null;
}

function isInsideAnyCity(lat: number, lon: number, cities: CityRow[]): boolean {
  return cities.some(
    (c) =>
      c.bounds_south !== null &&
      c.bounds_north !== null &&
      c.bounds_west !== null &&
      c.bounds_east !== null &&
      lat >= c.bounds_south &&
      lat <= c.bounds_north &&
      lon >= c.bounds_west &&
      lon <= c.bounds_east
  );
}

export function ReportScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const isHindi = i18n.language === 'hi';

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [configError, setConfigError] = useState(false);
  const [config, setConfig] = useState<LoadedConfig | null>(null);

  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<1 | 2 | 3>(2);
  const [peopleAffected, setPeopleAffected] = useState<number>(1);

  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLon, setPinLon] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);

  const [geocoding, setGeocoding] = useState(false);
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [geocodeFailed, setGeocodeFailed] = useState(false);
  const geocodeSeqRef = useRef(0);

  const [media, setMedia] = useState<SelectedMedia | null>(null);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [submittingStage, setSubmittingStage] = useState<
    'idle' | 'checking' | 'uploading' | 'submitting'
  >('idle');
  const [similarIssues, setSimilarIssues] = useState<SimilarIssueMatch[]>([]);
  const [similarModalOpen, setSimilarModalOpen] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [errorParams, setErrorParams] = useState<Record<string, unknown>>({});

  const categoriesById = useMemo(() => {
    const map = new Map<string, SimilarCategoryInfo>();
    for (const cat of config?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [config]);

  const reverseGeocodePin = useCallback(async (lat: number, lon: number) => {
    const seq = ++geocodeSeqRef.current;
    setGeocoding(true);
    setGeocodeFailed(false);

    try {
      const { data, error } = await supabase.functions.invoke('reverse-geocode', {
        body: { latitude: lat, longitude: lon },
      });
      if (seq !== geocodeSeqRef.current) return;

      if (error || !data || !data.ok) {
        setPlaceName(null);
        setGeocodeFailed(true);
        return;
      }

      const label = data.location_name || data.locality || null;
      setPlaceName(label);
      setGeocodeFailed(!label);
    } catch {
      if (seq !== geocodeSeqRef.current) return;
      setPlaceName(null);
      setGeocodeFailed(true);
    } finally {
      if (seq === geocodeSeqRef.current) {
        setGeocoding(false);
      }
    }
  }, []);

  const locateFromGps = useCallback(
    async (fallbackCities: CityRow[]) => {
      setLocating(true);
      setGpsDenied(false);

      try {
        if (Platform.OS === 'web') {
          if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
            const coords = await new Promise<{ latitude: number; longitude: number } | null>(
              (resolve) => {
                navigator.geolocation.getCurrentPosition(
                  (pos) =>
                    resolve({
                      latitude: pos.coords.latitude,
                      longitude: pos.coords.longitude,
                    }),
                  () => resolve(null),
                  { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
                );
              }
            );
            if (coords) {
              setPinLat(coords.latitude);
              setPinLon(coords.longitude);
              void reverseGeocodePin(coords.latitude, coords.longitude);
              return;
            }
          }
          setGpsDenied(true);
        } else {
          const perm = await Location.getForegroundPermissionsAsync();
          let granted = perm.granted;
          if (!granted) {
            const req = await Location.requestForegroundPermissionsAsync();
            granted = req.granted;
          }

          if (granted) {
            const pos = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            setPinLat(pos.coords.latitude);
            setPinLon(pos.coords.longitude);
            void reverseGeocodePin(pos.coords.latitude, pos.coords.longitude);
            return;
          }

          setGpsDenied(true);
        }
      } catch {
        setGpsDenied(true);
      } finally {
        setLocating(false);
      }

      const firstCenter = fallbackCities.length > 0 ? getCityCenter(fallbackCities[0]) : null;
      if (firstCenter) {
        setPinLat((prev) => prev ?? firstCenter.lat);
        setPinLon((prev) => prev ?? firstCenter.lon);
        void reverseGeocodePin(firstCenter.lat, firstCenter.lon);
      }
    },
    [reverseGeocodePin]
  );

  const loadFormConfig = useCallback(async () => {
    setLoadingConfig(true);
    setConfigError(false);

    try {
      const [catRes, cityRes, settingsRes] = await Promise.all([
        supabase
          .from('categories')
          .select('id, slug, name_en, name_hi, is_individual, sort_order')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('cities')
          .select('id, name_en, name_hi, center, bounds_south, bounds_west, bounds_north, bounds_east')
          .eq('is_active', true),
        supabase
          .from('settings')
          .select('key, value')
          .in('key', [
            'report_limits',
            'media_limits',
            'people_affected_options',
            'map_tile_url',
            'map_tile_attribution',
          ]),
      ]);

      if (catRes.error || cityRes.error || settingsRes.error) {
        setConfigError(true);
        return;
      }

      const settingsMap = new Map<string, unknown>(
        (settingsRes.data ?? []).map((row) => [row.key as string, row.value])
      );

      const reportLimits = settingsMap.get('report_limits') as ReportLimits | undefined;
      const mediaLimits = settingsMap.get('media_limits') as MediaLimits | undefined;
      const peopleOptions = settingsMap.get('people_affected_options') as number[] | undefined;
      const mapTileUrl = settingsMap.get('map_tile_url') as string | undefined;
      const mapTileAttribution = settingsMap.get('map_tile_attribution') as string | undefined;

      if (!reportLimits || !mediaLimits || !peopleOptions || !mapTileUrl || !mapTileAttribution) {
        setConfigError(true);
        return;
      }

      const loaded: LoadedConfig = {
        categories: (catRes.data ?? []) as CategoryRow[],
        cities: (cityRes.data ?? []) as CityRow[],
        reportLimits,
        mediaLimits,
        peopleAffectedOptions: peopleOptions,
        mapTileUrl,
        mapTileAttribution,
      };

      setConfig(loaded);
      setPeopleAffected((prev) =>
        loaded.peopleAffectedOptions.length > 0 && !loaded.peopleAffectedOptions.includes(prev)
          ? loaded.peopleAffectedOptions[0]
          : prev
      );

      const firstCenter = loaded.cities.length > 0 ? getCityCenter(loaded.cities[0]) : null;
      if (firstCenter) {
        setPinLat(firstCenter.lat);
        setPinLon(firstCenter.lon);
      }

      void locateFromGps(loaded.cities);
    } catch {
      setConfigError(true);
    } finally {
      setLoadingConfig(false);
    }
  }, [locateFromGps]);

  useEffect(() => {
    void loadFormConfig();
  }, [loadFormConfig]);

  async function processMediaAsset(
    asset: {
      uri: string;
      type?: 'image' | 'video' | 'livePhoto' | 'pairedVideo' | null;
      mimeType?: string | null;
      fileSize?: number | null;
      duration?: number | null;
    },
    mediaLimits: MediaLimits
  ) {
    if (asset.type === 'video') {
      const sizeBytes =
        typeof asset.fileSize === 'number' ? asset.fileSize : await getFileSizeBytes(asset.uri);
      const videoErr = validateVideoAgainstLimits(sizeBytes, asset.duration, mediaLimits);
      if (videoErr === 'report.videoTooLong') {
        setErrorParams({ max: mediaLimits.max_video_seconds });
        setErrorKey(videoErr);
        return;
      }
      if (videoErr === 'report.videoTooLarge') {
        setErrorParams({ max: mediaLimits.max_video_mb });
        setErrorKey(videoErr);
        return;
      }
      setMedia({
        uri: asset.uri,
        kind: 'video',
        mimeType: asset.mimeType || 'video/mp4',
        sizeBytes,
        durationSeconds: asset.duration ? Math.round(asset.duration / 1000) : undefined,
      });
    } else {
      const compressed = await compressPhotoWithinLimit(asset.uri, mediaLimits.max_image_kb);
      setMedia({
        uri: compressed.uri,
        kind: 'photo',
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
      });
    }
  }

  async function handleCaptureMedia(mode: 'photo' | 'video') {
    if (!config) return;
    setErrorKey(null);
    setProcessingMedia(true);

    try {
      if (Platform.OS === 'web') {
        const picked = await pickFileFromBrowser({
          accept: mode === 'video' ? 'video/*' : 'image/*',
          capture: 'environment',
        });
        if (!picked) return;
        await processMediaAsset(
          {
            uri: picked.uri,
            type: picked.type,
            mimeType: picked.mimeType,
            fileSize: picked.fileSize,
            duration: picked.durationMs,
          },
          config.mediaLimits
        );
        return;
      }

      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setErrorKey('report.cameraPermissionDenied');
        return;
      }

      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: mode === 'video' ? ['videos'] : ['images'],
        videoMaxDuration: mode === 'video' ? config.mediaLimits.max_video_seconds : undefined,
        quality: 1,
      });

      if (res.canceled || res.assets.length === 0) return;

      await processMediaAsset(res.assets[0], config.mediaLimits);
    } catch (err) {
      if (err instanceof Error && err.message === 'ERR_IMAGE_TOO_LARGE') {
        setErrorParams({ max: config.mediaLimits.max_image_kb });
        setErrorKey('report.imageTooLarge');
      } else {
        setErrorKey('report.mediaUploadError');
      }
    } finally {
      setProcessingMedia(false);
    }
  }

  async function handlePickMedia() {
    if (!config) return;
    setErrorKey(null);
    setProcessingMedia(true);

    try {
      if (Platform.OS === 'web') {
        const picked = await pickFileFromBrowser({ accept: 'image/*,video/*' });
        if (!picked) return;
        await processMediaAsset(
          {
            uri: picked.uri,
            type: picked.type,
            mimeType: picked.mimeType,
            fileSize: picked.fileSize,
            duration: picked.durationMs,
          },
          config.mediaLimits
        );
        return;
      }

      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorKey('report.mediaPermissionDenied');
        return;
      }

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 1,
      });

      if (res.canceled || res.assets.length === 0) return;

      await processMediaAsset(res.assets[0], config.mediaLimits);
    } catch (err) {
      if (err instanceof Error && err.message === 'ERR_IMAGE_TOO_LARGE') {
        setErrorParams({ max: config.mediaLimits.max_image_kb });
        setErrorKey('report.imageTooLarge');
      } else {
        setErrorKey('report.mediaUploadError');
      }
    } finally {
      setProcessingMedia(false);
    }
  }

  async function submitNewIssueWithPreservedForm() {
    if (!config || !profile || !categoryId || pinLat === null || pinLon === null) return;
    setErrorKey(null);
    setErrorParams({});

    try {
      const mediaPayload: Array<{ storage_path: string }> = [];
      if (media) {
        setSubmittingStage('uploading');
        const storagePath = await uploadIssueMedia(profile.id, media);
        mediaPayload.push({ storage_path: storagePath });
      }

      setSubmittingStage('submitting');
      await submitNewIssueReport({
        categoryId,
        title,
        description: description.trim() || null,
        latitude: pinLat,
        longitude: pinLon,
        urgency,
        peopleAffected,
        media: mediaPayload,
      });

      if (Platform.OS === 'web') {
        setSubmittedSuccess(true);
      } else {
        Alert.alert(t('report.successTitle'), t('report.successMessage'), [
          { text: t('common.ok'), onPress: () => navigation.goBack() },
        ]);
      }
    } catch (err) {
      setErrorKey(mapSubmitError(err as { message?: string }));
    } finally {
      setSubmittingStage('idle');
    }
  }

  async function handleSubmit() {
    if (!config || !profile || submittingStage !== 'idle') return;
    setErrorKey(null);
    setErrorParams({});

    const validationErr = validateReportForm({
      categoryId,
      title,
      description,
      latitude: pinLat,
      longitude: pinLon,
      limits: config.reportLimits,
    });

    if (validationErr) {
      if (validationErr === 'report.titleTooLong') {
        setErrorParams({ max: config.reportLimits.title_max_length });
      } else if (validationErr === 'report.descriptionTooLong') {
        setErrorParams({ max: config.reportLimits.description_max_length });
      }
      setErrorKey(validationErr);
      return;
    }

    if (!categoryId || pinLat === null || pinLon === null) return;

    try {
      setSubmittingStage('checking');
      const { matches } = await findSimilarIssues({
        categoryId,
        latitude: pinLat,
        longitude: pinLon,
        title,
      });

      if (matches.length > 0) {
        setSimilarIssues(matches);
        setSimilarModalOpen(true);
        setSubmittingStage('idle');
        return;
      }

      await submitNewIssueWithPreservedForm();
    } catch (err) {
      setErrorKey(mapDuplicateCheckError(err as { message?: string }));
      setSubmittingStage('idle');
    }
  }

  if (loadingConfig) {
    return (
      <CitizenShell
        activeRoute="Report"
        onNavigate={(route) => navigation.navigate(route)}
        title={t('report.screenTitle')}
      >
        <LoadingState message={t('report.loadingForm')} />
      </CitizenShell>
    );
  }

  if (configError || !config) {
    return (
      <CitizenShell
        activeRoute="Report"
        onNavigate={(route) => navigation.navigate(route)}
        title={t('report.screenTitle')}
      >
        <View className="py-6">
          <Banner variant="error" message={t('report.loadError')} className="mb-4" />
          <Button label={t('common.retry')} onPress={() => void loadFormConfig()} />
        </View>
      </CitizenShell>
    );
  }

  if (config.categories.length === 0) {
    return (
      <CitizenShell
        activeRoute="Report"
        onNavigate={(route) => navigation.navigate(route)}
        title={t('report.screenTitle')}
      >
        <EmptyState message={t('report.emptyCategories')} />
      </CitizenShell>
    );
  }

  if (submittedSuccess) {
    return (
      <CitizenShell
        activeRoute="Report"
        onNavigate={(route) => navigation.navigate(route)}
        title={t('report.screenTitle')}
      >
        <Card className="max-w-lg mx-auto my-6">
          <Text className="text-xl font-bold text-success">{t('report.successTitle')}</Text>
          <Text className="text-sm text-muted mt-2 mb-5">{t('report.successMessage')}</Text>
          <View className="flex-row flex-wrap gap-2">
            <Button
              label={t('home.navMyReports')}
              onPress={() => {
                setSubmittedSuccess(false);
                navigation.navigate('MyReports');
              }}
            />
            <Button
              label={t('home.navDashboard')}
              variant="secondary"
              onPress={() => {
                setSubmittedSuccess(false);
                navigation.navigate('Home');
              }}
            />
          </View>
        </Card>
      </CitizenShell>
    );
  }

  const outsideCity =
    pinLat !== null && pinLon !== null && !isInsideAnyCity(pinLat, pinLon, config.cities);
  const busy = submittingStage !== 'idle' || processingMedia;

  const titleFieldError =
    errorKey === 'report.titleRequired' || errorKey === 'report.titleTooLong'
      ? t(errorKey, errorParams)
      : null;
  const descriptionFieldError =
    errorKey === 'report.descriptionTooLong' ? t(errorKey, errorParams) : null;
  const formBannerError =
    errorKey && !titleFieldError && !descriptionFieldError ? t(errorKey, errorParams) : null;

  return (
    <CitizenShell
      activeRoute="Report"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('report.screenTitle')}
    >
      <View className="flex-row items-center justify-between mb-5">
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="min-h-[44px] min-w-[44px] justify-center pr-2"
        >
          <Text className="text-sm font-semibold text-foreground">{t('common.back')}</Text>
        </Pressable>
        <Text className="text-lg font-bold text-foreground flex-1 text-center">
          {t('report.screenTitle')}
        </Text>
        <View className="w-11" />
      </View>

      {formBannerError ? (
        <Banner variant="error" message={formBannerError} className="mb-4" />
      ) : null}

      <FormSection title={t('report.categoryLabel')}>
        <OptionPicker
          mode="modal"
          label={t('report.categoryLabel')}
          placeholder={t('report.selectCategory')}
          closeLabel={t('common.close')}
          value={categoryId}
          onChange={setCategoryId}
          options={config.categories.map((cat) => ({
            value: cat.id,
            label: isHindi ? cat.name_hi : cat.name_en,
          }))}
        />
      </FormSection>

      <TextField
        label={t('report.titleLabel')}
        value={title}
        onChangeText={setTitle}
        placeholder={t('report.titlePlaceholder')}
        maxLength={config.reportLimits.title_max_length}
        error={titleFieldError}
      />

      <TextField
        label={t('report.descriptionLabel')}
        value={description}
        onChangeText={setDescription}
        placeholder={t('report.descriptionPlaceholder')}
        multiline
        numberOfLines={3}
        maxLength={config.reportLimits.description_max_length}
        error={descriptionFieldError}
      />

      <FormSection title={t('report.locationLabel')} description={t('report.gpsExplanation')}>
        <Button
          label={locating ? t('report.locating') : t('report.useMyLocation')}
          variant="secondary"
          onPress={() => void locateFromGps(config.cities)}
          loading={locating}
          className="mb-2.5"
        />

        {gpsDenied ? (
          <Banner variant="warning" message={t('report.gpsDeniedHint')} className="mb-2.5" />
        ) : null}
        {outsideCity ? (
          <Banner variant="warning" message={t('report.outsideCityHint')} className="mb-2.5" />
        ) : null}

        {pinLat !== null && pinLon !== null ? (
          <LocationPickerMap
            latitude={pinLat}
            longitude={pinLon}
            tileUrl={config.mapTileUrl}
            tileAttribution={config.mapTileAttribution}
            onPinSettled={(lat, lon) => {
              setPinLat(lat);
              setPinLon(lon);
              void reverseGeocodePin(lat, lon);
            }}
          />
        ) : null}

        <View className="mt-2.5 rounded-md bg-surface border border-border-subtle px-3 py-2.5">
          {geocoding ? (
            <Text className="text-xs text-muted">{t('report.geocoding')}</Text>
          ) : placeName ? (
            <View>
              <Text className="text-sm font-medium text-foreground">{placeName}</Text>
              <Pressable
                onPress={() => void Linking.openURL('https://locationiq.com')}
                accessibilityRole="link"
                accessibilityLabel={t('report.geocodeAttribution')}
                className="min-h-[44px] justify-center"
              >
                <Text className="text-xs text-muted underline">{t('report.geocodeAttribution')}</Text>
              </Pressable>
            </View>
          ) : geocodeFailed ? (
            <Text className="text-xs text-muted">{t('report.nameUnavailable')}</Text>
          ) : null}
        </View>
      </FormSection>

      <FormSection title={t('report.urgencyLabel')}>
        <OptionPicker
          mode="chips"
          value={urgency}
          onChange={setUrgency}
          options={[
            { value: 1, label: t('report.urgencyLow') },
            { value: 2, label: t('report.urgencyMedium') },
            { value: 3, label: t('report.urgencyHigh') },
          ]}
        />
      </FormSection>

      <FormSection title={t('report.peopleAffectedLabel')}>
        <OptionPicker
          mode="chips"
          value={peopleAffected}
          onChange={setPeopleAffected}
          options={config.peopleAffectedOptions.map((opt) => ({
            value: opt,
            label: String(opt),
          }))}
        />
      </FormSection>

      <FormSection title={t('report.mediaLabel')}>
        {media ? (
          <Card className="p-3 flex-row items-center justify-between gap-3">
            <Text className="text-sm font-medium text-foreground flex-1">
              {media.kind === 'photo'
                ? t('report.selectedPhoto', { kb: Math.ceil(media.sizeBytes / 1024) })
                : t('report.selectedVideo', { mb: (media.sizeBytes / (1024 * 1024)).toFixed(1) })}
            </Text>
            <Button
              label={t('common.remove')}
              variant="danger"
              onPress={() => setMedia(null)}
            />
          </Card>
        ) : (
          <View className="gap-2">
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  label={processingMedia ? t('report.processingMedia') : t('report.takePhoto')}
                  variant="secondary"
                  onPress={() => void handleCaptureMedia('photo')}
                  loading={processingMedia}
                  disabled={busy}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={processingMedia ? t('report.processingMedia') : t('report.recordVideo')}
                  variant="secondary"
                  onPress={() => void handleCaptureMedia('video')}
                  loading={processingMedia}
                  disabled={busy}
                />
              </View>
            </View>
            <Button
              label={processingMedia ? t('report.processingMedia') : t('report.pickMedia')}
              variant="secondary"
              onPress={() => void handlePickMedia()}
              loading={processingMedia}
              disabled={busy}
            />
          </View>
        )}
      </FormSection>

      <Button
        label={
          submittingStage === 'checking'
            ? t('report.checkingDuplicates')
            : submittingStage === 'uploading'
            ? t('report.uploadingMedia')
            : submittingStage === 'submitting'
            ? t('report.submitting')
            : t('report.submit')
        }
        onPress={() => void handleSubmit()}
        loading={submittingStage !== 'idle'}
        disabled={busy}
        className="mt-2 mb-4"
      />

      <SimilarIssuesModal
        visible={similarModalOpen}
        issues={similarIssues}
        categoriesById={categoriesById}
        peopleAffectedOptions={config.peopleAffectedOptions}
        submittingNewIssue={submittingStage === 'uploading' || submittingStage === 'submitting'}
        onClose={() => setSimilarModalOpen(false)}
        onDifferentIssue={() => {
          setSimilarModalOpen(false);
          void submitNewIssueWithPreservedForm();
        }}
        onSupportComplete={() => {
          setSimilarModalOpen(false);
          if (Platform.OS === 'web') {
            navigation.navigate('MyReports');
          } else {
            navigation.goBack();
          }
        }}
      />
    </CitizenShell>
  );
}
