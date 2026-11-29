import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FolderKanban,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Sliders,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isMissingColumnOrTableError } from '../lib/rpcHelpers';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatPointToEwkt, parsePostgisPoint } from '../lib/geo';
import { getLocalizedName } from '../lib/format';
import { ErrorBanner, TableSkeleton } from '../components/ui/States';
import type {
  CategoryRow,
  CityRow,
  DepartmentRow,
  HotspotClusterSetting,
  LanguageCode,
  MediaLimitsSetting,
  PriorityCapsSetting,
  PriorityLevelsSetting,
  PriorityScoringCapsSetting,
  PriorityScoringWeightsSetting,
  PriorityWeightsSetting,
  ReportLimitsSetting,
} from '../types/database';

type SettingsTab = 'priority' | 'detection' | 'categories' | 'departments' | 'cities';

function readJsonSetting<T>(raw: unknown, fallback: T): T {
  if (raw && typeof raw === 'object') return raw as T;
  return fallback;
}

function readNumSetting(raw: unknown, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    settingsMap,
    categories,
    departments,
    cities,
    authorityAssignments,
    loading,
    refreshAll,
    updatePriorityScoringConfig,
    error,
  } = useCityScopeData();

  const [activeTab, setActiveTab] = useState<SettingsTab>('priority');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Tab 1: Priority weights, caps, levels
  const [weights, setWeights] = useState<PriorityWeightsSetting>({
    reports: 0.35,
    people_affected: 0.3,
    severity: 0.2,
    time_pending: 0.1,
    urgency: 0.05,
  });
  const [caps, setCaps] = useState<PriorityCapsSetting>({
    reports: 20,
    people_affected: 100,
    days_pending: 30,
  });
  const [levels, setLevels] = useState<PriorityLevelsSetting>({
    critical: 75,
    high: 50,
    medium: 30,
  });
  const [scoringWeights, setScoringWeights] = useState<PriorityScoringWeightsSetting>({
    urgency_severity: 25,
    people_affected: 20,
    community_support: 20,
    issue_age: 15,
    overdue_deadline: 10,
    geographic_recurrence: 10,
  });
  const [scoringCaps, setScoringCaps] = useState<PriorityScoringCapsSetting>({
    people_affected: 100,
    supporters: 20,
    age_days: 30,
    recurrence_radius_meters: 500,
    recurrence_count: 5,
  });

  // Tab 2: Detection & Map
  const [dupRadius, setDupRadius] = useState(100);
  const [dupSimilarity, setDupSimilarity] = useState(0.3);
  const [dupMaxResults, setDupMaxResults] = useState(5);
  const [hotspot, setHotspot] = useState<HotspotClusterSetting>({
    distance_meters: 300,
    min_points: 3,
  });
  const [privacyBlur, setPrivacyBlur] = useState(2);
  const [tileUrl, setTileUrl] = useState('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  const [tileAttribution, setTileAttribution] = useState('© OpenStreetMap contributors');
  const [mediaLimits, setMediaLimits] = useState<MediaLimitsSetting>({
    max_image_kb: 1024,
    max_video_seconds: 30,
    max_video_mb: 25,
  });
  const [reportLimits, setReportLimits] = useState<ReportLimitsSetting>({
    title_max_length: 120,
    description_max_length: 1000,
    max_media_per_report: 1,
  });
  const [notifSettings, setNotifSettings] = useState({
    notify_admins_on_new_issue: true,
    notify_citizens_on_status: true,
    notify_citizens_on_progress_note: true,
  });

  // Tab 3: Category editor
  const [editingCat, setEditingCat] = useState<CategoryRow | null>(null);
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [catSlug, setCatSlug] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameHi, setCatNameHi] = useState('');
  const [catDescEn, setCatDescEn] = useState('');
  const [catDescHi, setCatDescHi] = useState('');
  const [catSeverity, setCatSeverity] = useState(3);
  const [catDeptId, setCatDeptId] = useState('');
  const [catIndividual, setCatIndividual] = useState(false);
  const [catActive, setCatActive] = useState(true);

  // Tab 4: Department editor
  const [editingDept, setEditingDept] = useState<DepartmentRow | null>(null);
  const [deptFormOpen, setDeptFormOpen] = useState(false);
  const [deptNameEn, setDeptNameEn] = useState('');
  const [deptNameHi, setDeptNameHi] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptActive, setDeptActive] = useState(true);

  // Tab 5: City editor
  const [editingCity, setEditingCity] = useState<CityRow | null>(null);
  const [cityFormOpen, setCityFormOpen] = useState(false);
  const [cityNameEn, setCityNameEn] = useState('');
  const [cityNameHi, setCityNameHi] = useState('');
  const [cityLat, setCityLat] = useState('23.2599');
  const [cityLon, setCityLon] = useState('77.4126');
  const [citySouth, setCitySouth] = useState('23.15');
  const [cityWest, setCityWest] = useState('77.30');
  const [cityNorth, setCityNorth] = useState('23.35');
  const [cityEast, setCityEast] = useState('77.55');
  const [cityActive, setCityActive] = useState(true);

  // Sync form state whenever settingsMap refreshes from DB
  useEffect(() => {
    if (Object.keys(settingsMap).length === 0) return;
    setWeights(
      readJsonSetting<PriorityWeightsSetting>(settingsMap.priority_weights?.value, weights)
    );
    setCaps(readJsonSetting<PriorityCapsSetting>(settingsMap.priority_caps?.value, caps));
    setLevels(readJsonSetting<PriorityLevelsSetting>(settingsMap.priority_levels?.value, levels));
    setScoringWeights(
      readJsonSetting<PriorityScoringWeightsSetting>(
        settingsMap.priority_scoring_weights?.value,
        scoringWeights
      )
    );
    setScoringCaps(
      readJsonSetting<PriorityScoringCapsSetting>(
        settingsMap.priority_scoring_caps?.value,
        scoringCaps
      )
    );

    setDupRadius(readNumSetting(settingsMap.duplicate_radius_meters?.value, 100));
    setDupSimilarity(readNumSetting(settingsMap.duplicate_text_similarity_min?.value, 0.3));
    setDupMaxResults(readNumSetting(settingsMap.duplicate_max_results?.value, 5));
    setHotspot(
      readJsonSetting<HotspotClusterSetting>(settingsMap.hotspot_cluster?.value, {
        distance_meters: 300,
        min_points: 3,
      })
    );
    setPrivacyBlur(readNumSetting(settingsMap.privacy_blur_decimals?.value, 2));
    if (typeof settingsMap.map_tile_url?.value === 'string') {
      setTileUrl(settingsMap.map_tile_url.value);
    }
    if (typeof settingsMap.map_tile_attribution?.value === 'string') {
      setTileAttribution(settingsMap.map_tile_attribution.value);
    }
    setMediaLimits(
      readJsonSetting<MediaLimitsSetting>(settingsMap.media_limits?.value, mediaLimits)
    );
    setReportLimits(
      readJsonSetting<ReportLimitsSetting>(settingsMap.report_limits?.value, reportLimits)
    );
    setNotifSettings(
      readJsonSetting(settingsMap.notification_settings?.value, notifSettings)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsMap]);

  const weightsSum =
    weights.reports +
    weights.people_affected +
    weights.severity +
    weights.time_pending +
    weights.urgency;

  async function upsertSetting(key: string, value: unknown) {
    const query = supabase.from('settings');
    if (!(key in settingsMap) && typeof query.upsert === 'function') {
      const { error: upsertErr } = await query.upsert(
        { key, value, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );
      if (upsertErr) throw new Error(upsertErr.message);
      return;
    }

    const { error: updateErr } = await query
      .update({ value, updated_at: new Date().toISOString() })
      .eq('key', key);
    if (updateErr) throw new Error(updateErr.message);
  }

  const scoringSum =
    scoringWeights.urgency_severity +
    scoringWeights.people_affected +
    scoringWeights.community_support +
    scoringWeights.issue_age +
    scoringWeights.overdue_deadline +
    scoringWeights.geographic_recurrence;

  async function handleSaveScoringConfig(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (Math.abs(scoringSum - 100) > 0.01) {
      setFeedback({
        type: 'error',
        message: t('settings.scoringSumError', { sum: scoringSum.toFixed(1) }),
      });
      return;
    }
    if (!(levels.critical <= 100 && levels.critical > levels.high && levels.high > levels.medium && levels.medium > 0)) {
      setFeedback({ type: 'error', message: t('settings.levelsOrderError') });
      return;
    }

    setSaving(true);
    try {
      const res = await updatePriorityScoringConfig({
        weights: scoringWeights,
        caps: scoringCaps,
        levels,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
      } else {
        setFeedback({ type: 'success', message: t('settings.scoringSaveSuccess') });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePrioritySettings(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (Math.abs(weightsSum - 1) > 0.005) {
      setFeedback({
        type: 'error',
        message: t('settings.weightsSumError', { sum: weightsSum.toFixed(2) }),
      });
      return;
    }
    if (!(levels.critical > levels.high && levels.high > levels.medium && levels.medium > 0)) {
      setFeedback({ type: 'error', message: t('settings.levelsOrderError') });
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        upsertSetting('priority_weights', weights),
        upsertSetting('priority_caps', caps),
        upsertSetting('priority_levels', levels),
      ]);
      await refreshAll();
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('settings.saveError'),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDetectionAndMap(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await Promise.all([
        upsertSetting('duplicate_radius_meters', dupRadius),
        upsertSetting('duplicate_text_similarity_min', dupSimilarity),
        upsertSetting('duplicate_max_results', dupMaxResults),
        upsertSetting('hotspot_cluster', hotspot),
        upsertSetting('privacy_blur_decimals', privacyBlur),
        upsertSetting('map_tile_url', tileUrl.trim()),
        upsertSetting('map_tile_attribution', tileAttribution.trim()),
        upsertSetting('media_limits', mediaLimits),
        upsertSetting('report_limits', reportLimits),
        upsertSetting('notification_settings', notifSettings),
      ]);
      await refreshAll();
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('settings.saveError'),
      });
    } finally {
      setSaving(false);
    }
  }

  function openNewCategory() {
    setEditingCat(null);
    setCatSlug('');
    setCatNameEn('');
    setCatNameHi('');
    setCatDescEn('');
    setCatDescHi('');
    setCatSeverity(3);
    setCatDeptId('');
    setCatIndividual(false);
    setCatActive(true);
    setCatFormOpen(true);
    setFeedback(null);
  }

  function openEditCategory(cat: CategoryRow) {
    setEditingCat(cat);
    setCatSlug(cat.slug);
    setCatNameEn(cat.name_en);
    setCatNameHi(cat.name_hi);
    setCatDescEn(cat.description_en ?? '');
    setCatDescHi(cat.description_hi ?? '');
    setCatSeverity(cat.default_severity);
    setCatDeptId(cat.default_department_id ?? '');
    setCatIndividual(cat.is_individual);
    setCatActive(cat.is_active);
    setCatFormOpen(true);
    setFeedback(null);
  }

  async function handleSaveCategory(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!catSlug.trim() || !catNameEn.trim() || !catNameHi.trim()) {
      setFeedback({ type: 'error', message: t('settings.categoryForm.requiredError') });
      return;
    }
    setSaving(true);
    try {
      const basePayload = {
        slug: catSlug.trim(),
        name_en: catNameEn.trim(),
        name_hi: catNameHi.trim(),
        default_severity: Math.max(1, Math.min(5, Math.round(catSeverity))),
        default_department_id: catDeptId || null,
        is_individual: catIndividual,
        is_active: catActive,
      };
      const extendedPayload = {
        ...basePayload,
        description_en: catDescEn.trim() || null,
        description_hi: catDescHi.trim() || null,
      };
      let res = editingCat
        ? await supabase.from('categories').update(extendedPayload).eq('id', editingCat.id)
        : await supabase.from('categories').insert({
            ...extendedPayload,
            sort_order: categories.length + 1,
          });
      if (res.error && isMissingColumnOrTableError(res.error)) {
        res = editingCat
          ? await supabase.from('categories').update(basePayload).eq('id', editingCat.id)
          : await supabase.from('categories').insert({
              ...basePayload,
              sort_order: categories.length + 1,
            });
      }
      if (res.error) throw new Error(res.error.message);
      setCatFormOpen(false);
      await refreshAll();
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('settings.saveError'),
      });
    } finally {
      setSaving(false);
    }
  }

  function openNewDepartment() {
    setEditingDept(null);
    setDeptNameEn('');
    setDeptNameHi('');
    setDeptDesc('');
    setDeptActive(true);
    setDeptFormOpen(true);
    setFeedback(null);
  }

  function openEditDepartment(dept: DepartmentRow) {
    setEditingDept(dept);
    setDeptNameEn(dept.name_en);
    setDeptNameHi(dept.name_hi);
    setDeptDesc(dept.description ?? '');
    setDeptActive(dept.is_active !== false);
    setDeptFormOpen(true);
    setFeedback(null);
  }

  async function handleSaveDepartment(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!deptNameEn.trim() || !deptNameHi.trim()) {
      setFeedback({ type: 'error', message: t('settings.departmentForm.requiredError') });
      return;
    }
    setSaving(true);
    try {
      const basePayload = { name_en: deptNameEn.trim(), name_hi: deptNameHi.trim() };
      const extendedPayload = {
        ...basePayload,
        description: deptDesc.trim() || null,
        is_active: deptActive,
      };
      let res = editingDept
        ? await supabase.from('departments').update(extendedPayload).eq('id', editingDept.id)
        : await supabase.from('departments').insert(extendedPayload);
      if (res.error && isMissingColumnOrTableError(res.error)) {
        res = editingDept
          ? await supabase.from('departments').update(basePayload).eq('id', editingDept.id)
          : await supabase.from('departments').insert(basePayload);
      }
      if (res.error) throw new Error(res.error.message);
      setDeptFormOpen(false);
      await refreshAll();
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('settings.saveError'),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDepartment(id: string) {
    setFeedback(null);
    setSaving(true);
    try {
      const { error: delErr } = await supabase.from('departments').delete().eq('id', id);
      if (delErr) {
        setFeedback({ type: 'error', message: t('settings.departmentForm.deleteBlocked') });
      } else {
        await refreshAll();
        setFeedback({ type: 'success', message: t('settings.saveSuccess') });
      }
    } finally {
      setSaving(false);
    }
  }

  function openNewCity() {
    setEditingCity(null);
    setCityNameEn('');
    setCityNameHi('');
    setCityLat('23.2599');
    setCityLon('77.4126');
    setCitySouth('23.15');
    setCityWest('77.30');
    setCityNorth('23.35');
    setCityEast('77.55');
    setCityActive(true);
    setCityFormOpen(true);
    setFeedback(null);
  }

  function openEditCity(city: CityRow) {
    const center = parsePostgisPoint(city.center);
    setEditingCity(city);
    setCityNameEn(city.name_en);
    setCityNameHi(city.name_hi);
    setCityLat(center ? String(center.latitude) : '23.2599');
    setCityLon(center ? String(center.longitude) : '77.4126');
    setCitySouth(city.bounds_south !== null ? String(city.bounds_south) : '');
    setCityWest(city.bounds_west !== null ? String(city.bounds_west) : '');
    setCityNorth(city.bounds_north !== null ? String(city.bounds_north) : '');
    setCityEast(city.bounds_east !== null ? String(city.bounds_east) : '');
    setCityActive(city.is_active);
    setCityFormOpen(true);
    setFeedback(null);
  }

  async function handleSaveCity(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const lat = Number(cityLat);
    const lon = Number(cityLon);
    if (!cityNameEn.trim() || !cityNameHi.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      setFeedback({ type: 'error', message: t('settings.cityForm.requiredError') });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name_en: cityNameEn.trim(),
        name_hi: cityNameHi.trim(),
        center: formatPointToEwkt(lat, lon),
        bounds_south: citySouth ? Number(citySouth) : null,
        bounds_west: cityWest ? Number(cityWest) : null,
        bounds_north: cityNorth ? Number(cityNorth) : null,
        bounds_east: cityEast ? Number(cityEast) : null,
        is_active: cityActive,
      };
      const res = editingCity
        ? await supabase.from('cities').update(payload).eq('id', editingCity.id)
        : await supabase.from('cities').insert(payload);
      if (res.error) throw new Error(res.error.message);
      setCityFormOpen(false);
      await refreshAll();
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('settings.saveError'),
      });
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{ id: SettingsTab; labelKey: string; icon: typeof Sliders }> = [
    { id: 'priority', labelKey: 'settings.tabs.priority', icon: Sliders },
    { id: 'detection', labelKey: 'settings.tabs.detection', icon: Globe },
    { id: 'categories', labelKey: 'settings.tabs.categories', icon: FolderKanban },
    { id: 'departments', labelKey: 'settings.tabs.departments', icon: Building2 },
    { id: 'cities', labelKey: 'settings.tabs.cities', icon: MapPin },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {t('settings.title')}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{t('settings.subtitle')}</p>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48]'
              : 'border-[#E88D75] bg-[#FBE4DF] text-[#963626]'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3" role="tablist">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#286D67] text-[#FFFDF8] shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {loading && Object.keys(settingsMap).length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <TableSkeleton rows={5} />
        </div>
      ) : null}

      {/* TAB 1: Priority Weights, Caps, Thresholds */}
      {!(loading && Object.keys(settingsMap).length === 0) && activeTab === 'priority' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveScoringConfig} noValidate className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t('settings.scoringTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('settings.scoringSubtitle')}</p>
                </div>
                <span
                  className={`font-mono-num rounded-md px-2.5 py-1 text-xs font-semibold ${
                    Math.abs(scoringSum - 100) <= 0.01
                      ? 'bg-[#DCEFE4] text-[#1D5C48] border border-[#9CD0B4]'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {t('settings.scoringSumLabel', { sum: scoringSum.toFixed(1) })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(
                  [
                    ['urgency_severity', 'settings.scoringFields.urgencySeverity'],
                    ['people_affected', 'settings.scoringFields.peopleAffected'],
                    ['community_support', 'settings.scoringFields.communitySupport'],
                    ['issue_age', 'settings.scoringFields.issueAge'],
                    ['overdue_deadline', 'settings.scoringFields.overdueDeadline'],
                    ['geographic_recurrence', 'settings.scoringFields.geographicRecurrence'],
                  ] as const
                ).map(([field, labelKey]) => (
                  <div key={field}>
                    <label
                      htmlFor={`scoring-${field}`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {t(labelKey)}
                    </label>
                    <input
                      id={`scoring-${field}`}
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={scoringWeights[field]}
                      onChange={(e) =>
                        setScoringWeights((prev) => ({
                          ...prev,
                          [field]: Number(e.target.value) || 0,
                        }))
                      }
                      className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label htmlFor="scap-people" className="block text-[11px] font-medium text-slate-700 mb-1">
                    {t('settings.fields.peopleCap')}
                  </label>
                  <input
                    id="scap-people"
                    type="number"
                    min="1"
                    value={scoringCaps.people_affected}
                    onChange={(e) =>
                      setScoringCaps((p) => ({
                        ...p,
                        people_affected: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="scap-supporters" className="block text-[11px] font-medium text-slate-700 mb-1">
                    {t('settings.scoringFields.supportersCap')}
                  </label>
                  <input
                    id="scap-supporters"
                    type="number"
                    min="1"
                    value={scoringCaps.supporters}
                    onChange={(e) =>
                      setScoringCaps((p) => ({
                        ...p,
                        supporters: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="scap-age" className="block text-[11px] font-medium text-slate-700 mb-1">
                    {t('settings.fields.daysCap')}
                  </label>
                  <input
                    id="scap-age"
                    type="number"
                    min="1"
                    value={scoringCaps.age_days}
                    onChange={(e) =>
                      setScoringCaps((p) => ({
                        ...p,
                        age_days: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="scap-rec-radius" className="block text-[11px] font-medium text-slate-700 mb-1">
                    {t('settings.scoringFields.recurrenceRadius')}
                  </label>
                  <input
                    id="scap-rec-radius"
                    type="number"
                    min="50"
                    max="5000"
                    value={scoringCaps.recurrence_radius_meters}
                    onChange={(e) =>
                      setScoringCaps((p) => ({
                        ...p,
                        recurrence_radius_meters: Math.max(50, Number(e.target.value) || 500),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="scap-rec-cnt" className="block text-[11px] font-medium text-slate-700 mb-1">
                    {t('settings.scoringFields.recurrenceCap')}
                  </label>
                  <input
                    id="scap-rec-cnt"
                    type="number"
                    min="1"
                    value={scoringCaps.recurrence_count}
                    onChange={(e) =>
                      setScoringCaps((p) => ({
                        ...p,
                        recurrence_count: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="cs-comic-btn rounded-lg bg-[#286D67] px-4 py-2 text-xs font-medium text-white hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? t('common.saving') : t('settings.saveScoringModel')}
                </button>
              </div>
            </div>
          </form>

          <form onSubmit={handleSavePrioritySettings} noValidate className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('settings.weightsTitle')}
                </h3>
                <p className="text-xs text-slate-500">{t('settings.weightsSubtitle')}</p>
              </div>
              <span
                className={`font-mono-num rounded-md px-2.5 py-1 text-xs font-semibold ${
                  Math.abs(weightsSum - 1) <= 0.005
                    ? 'bg-[#DCEFE4] text-[#1D5C48] border border-[#9CD0B4]'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {t('settings.weightsSumLabel', { sum: weightsSum.toFixed(2) })}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(
                [
                  ['reports', 'settings.fields.reportsWeight'],
                  ['people_affected', 'settings.fields.peopleWeight'],
                  ['severity', 'settings.fields.severityWeight'],
                  ['time_pending', 'settings.fields.timeWeight'],
                  ['urgency', 'settings.fields.urgencyWeight'],
                ] as const
              ).map(([field, labelKey]) => (
                <div key={field}>
                  <label
                    htmlFor={`weight-${field}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {t(labelKey)}
                  </label>
                  <input
                    id={`weight-${field}`}
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={weights[field]}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [field]: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.capsTitle')}</h3>
                <p className="text-xs text-slate-500">{t('settings.capsSubtitle')}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cap-reports" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.reportsCap')}
                  </label>
                  <input
                    id="cap-reports"
                    type="number"
                    min="1"
                    value={caps.reports}
                    onChange={(e) =>
                      setCaps((p) => ({ ...p, reports: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cap-people" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.peopleCap')}
                  </label>
                  <input
                    id="cap-people"
                    type="number"
                    min="1"
                    value={caps.people_affected}
                    onChange={(e) =>
                      setCaps((p) => ({
                        ...p,
                        people_affected: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cap-days" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.daysCap')}
                  </label>
                  <input
                    id="cap-days"
                    type="number"
                    min="1"
                    value={caps.days_pending}
                    onChange={(e) =>
                      setCaps((p) => ({
                        ...p,
                        days_pending: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('settings.levelsTitle')}
                </h3>
                <p className="text-xs text-slate-500">{t('settings.levelsSubtitle')}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="lvl-critical" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.criticalThreshold')}
                  </label>
                  <input
                    id="lvl-critical"
                    type="number"
                    min="1"
                    max="100"
                    value={levels.critical}
                    onChange={(e) =>
                      setLevels((p) => ({ ...p, critical: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="lvl-high" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.highThreshold')}
                  </label>
                  <input
                    id="lvl-high"
                    type="number"
                    min="1"
                    max="100"
                    value={levels.high}
                    onChange={(e) =>
                      setLevels((p) => ({ ...p, high: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="lvl-medium" className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.fields.mediumThreshold')}
                  </label>
                  <input
                    id="lvl-medium"
                    type="number"
                    min="1"
                    max="100"
                    value={levels.medium}
                    onChange={(e) =>
                      setLevels((p) => ({ ...p, medium: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="cs-comic-btn rounded-lg bg-[#286D67] px-4 py-2 text-xs font-medium text-white hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
        </div>
      )}

      {/* TAB 2: Duplicate Detection, Clustering & Map Config */}
      {activeTab === 'detection' && (
        <form onSubmit={handleSaveDetectionAndMap} noValidate className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t('settings.detectionTitle')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dup-radius" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.duplicateRadius')}
                </label>
                <input
                  id="dup-radius"
                  type="number"
                  min="10"
                  value={dupRadius}
                  onChange={(e) => setDupRadius(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dup-sim" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.similarityMin')}
                </label>
                <input
                  id="dup-sim"
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={dupSimilarity}
                  onChange={(e) => setDupSimilarity(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dup-max" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.duplicateMax')}
                </label>
                <input
                  id="dup-max"
                  type="number"
                  min="1"
                  max="20"
                  value={dupMaxResults}
                  onChange={(e) => setDupMaxResults(Number(e.target.value) || 1)}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="hs-dist" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.hotspotDistance')}
                </label>
                <input
                  id="hs-dist"
                  type="number"
                  min="50"
                  value={hotspot.distance_meters}
                  onChange={(e) =>
                    setHotspot((p) => ({ ...p, distance_meters: Number(e.target.value) || 50 }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="hs-min" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.hotspotMinPoints')}
                </label>
                <input
                  id="hs-min"
                  type="number"
                  min="2"
                  value={hotspot.min_points}
                  onChange={(e) =>
                    setHotspot((p) => ({ ...p, min_points: Number(e.target.value) || 2 }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="priv-blur" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.privacyBlur')}
                </label>
                <input
                  id="priv-blur"
                  type="number"
                  min="1"
                  max="5"
                  value={privacyBlur}
                  onChange={(e) => setPrivacyBlur(Number(e.target.value) || 2)}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">{t('settings.mapConfigTitle')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tile-url" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.tileUrl')}
                </label>
                <input
                  id="tile-url"
                  type="text"
                  value={tileUrl}
                  onChange={(e) => setTileUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tile-attr" className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.tileAttribution')}
                </label>
                <input
                  id="tile-attr"
                  type="text"
                  value={tileAttribution}
                  onChange={(e) => setTileAttribution(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#286D67] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.maxImageKb')}
                </label>
                <input
                  type="number"
                  min="100"
                  value={mediaLimits.max_image_kb}
                  onChange={(e) =>
                    setMediaLimits((p) => ({ ...p, max_image_kb: Number(e.target.value) || 100 }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.maxVideoSeconds')}
                </label>
                <input
                  type="number"
                  min="5"
                  value={mediaLimits.max_video_seconds}
                  onChange={(e) =>
                    setMediaLimits((p) => ({
                      ...p,
                      max_video_seconds: Number(e.target.value) || 5,
                    }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.maxVideoMb')}
                </label>
                <input
                  type="number"
                  min="1"
                  value={mediaLimits.max_video_mb}
                  onChange={(e) =>
                    setMediaLimits((p) => ({ ...p, max_video_mb: Number(e.target.value) || 1 }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.titleMaxLength')}
                </label>
                <input
                  type="number"
                  min="20"
                  value={reportLimits.title_max_length}
                  onChange={(e) =>
                    setReportLimits((p) => ({
                      ...p,
                      title_max_length: Number(e.target.value) || 20,
                    }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('settings.fields.descriptionMaxLength')}
                </label>
                <input
                  type="number"
                  min="100"
                  value={reportLimits.description_max_length}
                  onChange={(e) =>
                    setReportLimits((p) => ({
                      ...p,
                      description_max_length: Number(e.target.value) || 100,
                    }))
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {t('settings.notificationConfigTitle')}
            </h3>
            <div className="space-y-2.5 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettings.notify_admins_on_new_issue}
                  onChange={(e) =>
                    setNotifSettings((p) => ({
                      ...p,
                      notify_admins_on_new_issue: e.target.checked,
                    }))
                  }
                />
                <span>{t('settings.fields.notifyAdminsNewIssue')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettings.notify_citizens_on_status}
                  onChange={(e) =>
                    setNotifSettings((p) => ({
                      ...p,
                      notify_citizens_on_status: e.target.checked,
                    }))
                  }
                />
                <span>{t('settings.fields.notifyCitizensStatus')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettings.notify_citizens_on_progress_note}
                  onChange={(e) =>
                    setNotifSettings((p) => ({
                      ...p,
                      notify_citizens_on_progress_note: e.target.checked,
                    }))
                  }
                />
                <span>{t('settings.fields.notifyCitizensProgressNote')}</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="cs-comic-btn rounded-lg bg-[#286D67] px-4 py-2 text-xs font-medium text-white hover:bg-[#1F5752] disabled:opacity-50 cursor-pointer"
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Categories */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewCategory}
              className="cs-comic-btn inline-flex items-center gap-1.5 rounded-lg bg-[#286D67] px-3 py-2 text-xs font-medium text-white hover:bg-[#1F5752] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('settings.categoryForm.add')}</span>
            </button>
          </div>

          {catFormOpen && (
            <form
              onSubmit={handleSaveCategory}
              className="rounded-xl border border-[#65CFC6] bg-white p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                {editingCat ? t('settings.categoryForm.editTitle') : t('settings.categoryForm.newTitle')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.slug')}
                  </label>
                  <input
                    type="text"
                    value={catSlug}
                    onChange={(e) => setCatSlug(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.nameEn')}
                  </label>
                  <input
                    type="text"
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.nameHi')}
                  </label>
                  <input
                    type="text"
                    value={catNameHi}
                    onChange={(e) => setCatNameHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.descriptionEn')}
                  </label>
                  <input
                    type="text"
                    value={catDescEn}
                    onChange={(e) => setCatDescEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.descriptionHi')}
                  </label>
                  <input
                    type="text"
                    value={catDescHi}
                    onChange={(e) => setCatDescHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.severity')}
                  </label>
                  <select
                    value={catSeverity}
                    onChange={(e) => setCatSeverity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.categoryForm.department')}
                  </label>
                  <select
                    value={catDeptId}
                    onChange={(e) => setCatDeptId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="">{t('common.unassigned')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {getLocalizedName(d, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-4 pt-5 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={catIndividual}
                      onChange={(e) => setCatIndividual(e.target.checked)}
                    />
                    <span>{t('settings.categoryForm.individual')}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={catActive}
                      onChange={(e) => setCatActive(e.target.checked)}
                    />
                    <span>{t('settings.categoryForm.active')}</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#286D67] px-3 py-1.5 text-xs font-medium text-white"
                >
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th scope="col" className="py-2.5 px-4">{t('settings.categoryForm.nameEn')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.categoryForm.nameHi')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.categoryForm.severity')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.categoryForm.department')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.categoryForm.individual')}</th>
                  <th scope="col" className="py-2.5 px-4 text-right">{t('common.edit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => {
                  const dept = departments.find((d) => d.id === cat.default_department_id);
                  return (
                    <tr key={cat.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{cat.name_en}</td>
                      <td className="py-2.5 px-3 text-slate-700">{cat.name_hi}</td>
                      <td className="py-2.5 px-3 font-mono-num">{cat.default_severity}/5</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {dept ? getLocalizedName(dept, lang) : t('common.unassigned')}
                      </td>
                      <td className="py-2.5 px-3">
                        {cat.is_individual ? t('common.yes') : t('common.no')}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>{t('common.edit')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Departments */}
      {activeTab === 'departments' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewDepartment}
              className="cs-comic-btn inline-flex items-center gap-1.5 rounded-lg bg-[#286D67] px-3 py-2 text-xs font-medium text-white hover:bg-[#1F5752] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('settings.departmentForm.add')}</span>
            </button>
          </div>

          {deptFormOpen && (
            <form
              onSubmit={handleSaveDepartment}
              className="rounded-xl border border-[#65CFC6] bg-white p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                {editingDept
                  ? t('settings.departmentForm.editTitle')
                  : t('settings.departmentForm.newTitle')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.departmentForm.nameEn')}
                  </label>
                  <input
                    type="text"
                    value={deptNameEn}
                    onChange={(e) => setDeptNameEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.departmentForm.nameHi')}
                  </label>
                  <input
                    type="text"
                    value={deptNameHi}
                    onChange={(e) => setDeptNameHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.departmentForm.description')}
                  </label>
                  <input
                    type="text"
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex items-center pt-4 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={deptActive}
                      onChange={(e) => setDeptActive(e.target.checked)}
                    />
                    <span>{t('settings.departmentForm.active')}</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeptFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#286D67] px-3 py-1.5 text-xs font-medium text-white"
                >
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th scope="col" className="py-2.5 px-4">{t('settings.departmentForm.nameEn')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.departmentForm.nameHi')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.departmentForm.categoriesCol')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.departmentForm.officersCol')}</th>
                  <th scope="col" className="py-2.5 px-4 text-right">{t('dashboard.priorityQueue.columns.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((dept) => {
                  const deptCatCount = categories.filter((c) => c.default_department_id === dept.id).length;
                  const deptOfficerCount = new Set(
                    authorityAssignments
                      .filter((a) => a.department_id === dept.id && a.is_active)
                      .map((a) => a.user_id)
                  ).size;
                  return (
                  <tr key={dept.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{dept.name_en}</td>
                    <td className="py-2.5 px-3 text-slate-700">{dept.name_hi}</td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-600">{deptCatCount}</td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-700">
                      <span className="mr-2 font-semibold">{deptOfficerCount}</span>
                      <Link
                        to="/admin/accounts"
                        className="text-[11px] font-medium text-[#286D67] hover:underline"
                      >
                        {t('settings.departmentForm.manageOfficersLink')}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditDepartment(dept)}
                        className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>{t('common.edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDepartment(dept.id)}
                        className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>{t('common.delete')}</span>
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: Cities */}
      {activeTab === 'cities' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewCity}
              className="cs-comic-btn inline-flex items-center gap-1.5 rounded-lg bg-[#286D67] px-3 py-2 text-xs font-medium text-white hover:bg-[#1F5752] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('settings.cityForm.add')}</span>
            </button>
          </div>

          {cityFormOpen && (
            <form
              onSubmit={handleSaveCity}
              className="rounded-xl border border-[#65CFC6] bg-white p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                {editingCity ? t('settings.cityForm.editTitle') : t('settings.cityForm.newTitle')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.nameEn')}
                  </label>
                  <input
                    type="text"
                    value={cityNameEn}
                    onChange={(e) => setCityNameEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.nameHi')}
                  </label>
                  <input
                    type="text"
                    value={cityNameHi}
                    onChange={(e) => setCityNameHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.centerLat')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cityLat}
                    onChange={(e) => setCityLat(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.centerLon')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cityLon}
                    onChange={(e) => setCityLon(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.south')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={citySouth}
                    onChange={(e) => setCitySouth(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.west')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cityWest}
                    onChange={(e) => setCityWest(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.north')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cityNorth}
                    onChange={(e) => setCityNorth(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('settings.cityForm.east')}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cityEast}
                    onChange={(e) => setCityEast(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={cityActive}
                  onChange={(e) => setCityActive(e.target.checked)}
                />
                <span>{t('settings.cityForm.active')}</span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCityFormOpen(false)}
                  className="cs-comic-btn-sm rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cs-comic-btn-sm rounded-lg bg-[#286D67] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th scope="col" className="py-2.5 px-4">{t('settings.cityForm.nameEn')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.cityForm.nameHi')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('issues.detail.exactLocation')}</th>
                  <th scope="col" className="py-2.5 px-3">{t('settings.cityForm.active')}</th>
                  <th scope="col" className="py-2.5 px-4 text-right">{t('common.edit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cities.map((city) => {
                  const pt = parsePostgisPoint(city.center);
                  return (
                    <tr key={city.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{city.name_en}</td>
                      <td className="py-2.5 px-3 text-slate-700">{city.name_hi}</td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-600">
                        {pt ? `${pt.latitude.toFixed(4)}, ${pt.longitude.toFixed(4)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3">{city.is_active ? t('common.yes') : t('common.no')}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditCity(city)}
                          className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>{t('common.edit')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
