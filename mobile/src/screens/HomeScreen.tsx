import { createElement, useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { CitizenShell } from '../components/CitizenShell';
import { Banner, Button, Card, StatusBadge } from '../components/ui';
import {
  fetchCitizenMetadata,
  fetchMyReportedIssues,
  fetchNearbyIssues,
  type CitizenCategory,
  type MyReportedIssue,
  type NearbyIssueItem,
} from '../lib/citizenApi';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Home'>;

function formatShortDate(iso: string, isHindi: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

const CITIZEN_STATUS_DONUT = [
  { key: 'reported', color: '#F1D995' },
  { key: 'verified', color: '#A9B6E8' },
  { key: 'assigned', color: '#9B75C7' },
  { key: 'in_progress', color: '#E8A975' },
  { key: 'resolved', color: '#65CFC6' },
] as const;

export function HomeScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { profile, session, signOut } = useAuth();
  const isHindi = i18n.language === 'hi';

  const [reports, setReports] = useState<MyReportedIssue[]>([]);
  const [nearby, setNearby] = useState<NearbyIssueItem[]>([]);
  const [categoriesById, setCategoriesById] = useState<Map<string, CitizenCategory>>(new Map());
  const [migrationPending, setMigrationPending] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const [meta, myRes] = await Promise.all([
        fetchCitizenMetadata(),
        fetchMyReportedIssues(session.user.id),
      ]);

      const catMap = new Map<string, CitizenCategory>();
      for (const cat of meta.categories) {
        catMap.set(cat.id, cat);
      }
      setCategoriesById(catMap);
      setReports(myRes.items);
      setMigrationPending(!myRes.backendReady);

      const firstCity = meta.cities[0];
      let centerLat: number | null = null;
      let centerLon: number | null = null;
      if (firstCity?.center && Array.isArray(firstCity.center.coordinates)) {
        centerLon = firstCity.center.coordinates[0];
        centerLat = firstCity.center.coordinates[1];
      } else if (
        firstCity &&
        firstCity.bounds_south !== null &&
        firstCity.bounds_north !== null &&
        firstCity.bounds_west !== null &&
        firstCity.bounds_east !== null
      ) {
        centerLat = (firstCity.bounds_south + firstCity.bounds_north) / 2;
        centerLon = (firstCity.bounds_west + firstCity.bounds_east) / 2;
      }

      if (centerLat !== null && centerLon !== null) {
        const nearbyRes = await fetchNearbyIssues({
          latitude: centerLat,
          longitude: centerLon,
          radiusMeters: 5000,
        });
        setNearby(nearbyRes.items);
        if (!nearbyRes.backendReady) {
          setMigrationPending(true);
        }
      }
    } catch {
      // Dashboard widgets degrade silently when running offline or in unit test mocks.
    }
  }, [session?.user?.id]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const stats = useMemo(() => {
    const total = reports.length;
    const open = reports.filter(
      (r) => r.status !== 'resolved' && r.status !== 'rejected'
    ).length;
    const resolved = reports.filter((r) => r.status === 'resolved').length;
    const supported = reports.filter((r) => r.my_report_kind === 'support').length;
    const byStatus: Record<string, number> = {
      reported: 0,
      verified: 0,
      assigned: 0,
      in_progress: 0,
      resolved: 0,
    };
    for (const r of reports) {
      if (r.status in byStatus) {
        byStatus[r.status] += 1;
      }
    }
    return { total, open, resolved, supported, byStatus };
  }, [reports]);

  const displayName = profile?.full_name || session?.user.email || t('common.citizen');
  const roleText =
    profile?.role === 'admin'
      ? t('common.admin')
      : profile?.role === 'authority'
      ? t('common.authority')
      : t('common.citizen');

  const recentReports = reports.slice(0, 4);
  const recentNearby = nearby.slice(0, 4);

  // Donut arcs for Contrasting Dark Status Card on web
  const donutSegments = useMemo(() => {
    const r = 50;
    const c = 2 * Math.PI * r;
    const total = Math.max(
      0,
      CITIZEN_STATUS_DONUT.reduce((sum, item) => sum + (stats.byStatus[item.key] ?? 0), 0)
    );
    const activeNonZero = CITIZEN_STATUS_DONUT.filter(
      (item) => (stats.byStatus[item.key] ?? 0) > 0
    ).length;
    const gap = activeNonZero > 1 ? 4 : 0;

    return CITIZEN_STATUS_DONUT.reduce<{
      offset: number;
      items: Array<{ key: string; color: string; count: number; arc: number; dashOffset: number }>;
    }>(
      (acc, item) => {
        const count = stats.byStatus[item.key] ?? 0;
        const raw = total > 0 ? (count / total) * c : 0;
        const arc = count > 0 ? Math.max(4, raw - gap) : 0;
        return {
          offset: acc.offset + raw,
          items: [
            ...acc.items,
            {
              key: item.key,
              color: item.color,
              count,
              arc,
              dashOffset: -acc.offset,
            },
          ],
        };
      },
      { offset: 0, items: [] }
    ).items;
  }, [stats.byStatus]);

  const circumference = 2 * Math.PI * 50;

  return (
    <CitizenShell
      activeRoute="Home"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('home.portalTitle')}
    >
      {Platform.OS !== 'web' ? (
        <View className="flex-row items-center justify-between gap-2 mb-5 flex-wrap">
          <Text className="text-sm font-semibold text-foreground shrink">
            {t('common.appName')}
          </Text>
          <LanguageSwitcher />
        </View>
      ) : null}

      {migrationPending ? (
        <Banner variant="info" message={t('home.migrationNotice')} className="mb-4" />
      ) : null}

      {profile?.role === 'admin' || profile?.role === 'authority' ? (
        <Banner
          variant="info"
          message={t('home.staffNotice', { role: roleText })}
          className="mb-4"
        />
      ) : null}

      {/* Editorial Header matching Admin Overview */}
      <View className="pb-5 mb-5 border-b border-border-subtle flex-col md:flex-row md:items-end md:justify-between gap-4">
        <View className="flex-1">
          <View className="flex-row items-center gap-2 mb-2 flex-wrap">
            <View className="rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 flex-row items-center gap-1.5">
              <View className="h-1.5 w-1.5 rounded-full bg-primary" />
              <Text className="text-[11px] font-semibold text-primary">{t('home.portalTitle')}</Text>
            </View>
            <View className="rounded-full border border-border-subtle bg-surface-subtle/80 px-2.5 py-0.5">
              <Text className="text-[11px] font-medium text-muted">
                {t('home.roleLabel', { role: roleText })}
              </Text>
            </View>
          </View>

          <Text
            className="text-2xl font-bold text-foreground"
            style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
          >
            {t('home.welcome', { name: displayName })}
          </Text>
          <Text className="text-sm text-muted mt-1">{t('home.placeholderNote')}</Text>
        </View>

        <View className="flex-row flex-wrap gap-2">
          <Button
            label={t('home.reportIssue')}
            onPress={() => navigation.navigate('Report')}
          />
          {Platform.OS !== 'web' ? (
            <Button
              label={t('common.logout')}
              variant="secondary"
              onPress={() => void signOut()}
            />
          ) : null}
        </View>
      </View>

      {/* Primary KPI Hierarchy + Contrasting Dark Status Panel */}
      <View className="flex-col xl:flex-row gap-4 mb-5">
        {/* Left: Hero Total + 3 Modular KPI Cards */}
        <View className="flex-1 gap-3.5">
          <Card className="relative overflow-hidden">
            <Text className="text-xs font-bold uppercase tracking-wider text-primary">
              {t('home.kpiTotal')}
            </Text>
            <View className="flex-row items-baseline gap-3 mt-3 mb-4 flex-wrap">
              <Text
                className="text-4xl font-bold text-foreground"
                style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
              >
                {stats.total}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="rounded-full bg-warning-bg px-2.5 py-0.5 border border-warning-border">
                  <Text className="text-[11px] font-semibold text-warning">
                    {stats.open} {t('home.kpiOpen')}
                  </Text>
                </View>
                <View className="rounded-full bg-success-bg px-2.5 py-0.5 border border-success-border">
                  <Text className="text-[11px] font-semibold text-success">
                    {stats.resolved} {t('home.kpiResolved')}
                  </Text>
                </View>
              </View>
            </View>
            <View className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden flex-row">
              {stats.total > 0 ? (
                <>
                  {stats.open > 0 ? (
                    <View
                      className="h-full bg-[#D4A73C]"
                      style={{ width: `${Math.max(8, (stats.open / stats.total) * 100)}%` }}
                    />
                  ) : null}
                  {stats.resolved > 0 ? (
                    <View
                      className="h-full bg-[#286D67]"
                      style={{ width: `${Math.max(8, (stats.resolved / stats.total) * 100)}%` }}
                    />
                  ) : null}
                </>
              ) : null}
            </View>
          </Card>

          <View className="flex-row flex-wrap gap-3">
            <Card className="flex-1 min-w-[130px]">
              <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t('home.kpiOpen')}
              </Text>
              <Text className="text-2xl font-bold text-warning mt-1">{stats.open}</Text>
            </Card>
            <Card className="flex-1 min-w-[130px]">
              <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t('home.kpiResolved')}
              </Text>
              <Text className="text-2xl font-bold text-success mt-1">{stats.resolved}</Text>
            </Card>
            <Card className="flex-1 min-w-[130px]">
              <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t('home.kpiSupported')}
              </Text>
              <Text className="text-2xl font-bold text-primary mt-1">{stats.supported}</Text>
            </Card>
          </View>
        </View>

        {/* Right: Contrasting Dark Charcoal-Teal Status Donut Panel */}
        <View
          className={`w-full xl:w-[360px] shrink-0 rounded-3xl border border-[#2C3A37] p-5 justify-between ${
            Platform.OS === 'web' ? 'cs-dark-glass-card' : 'bg-[#1B2624]'
          }`}
        >
          <View className="flex-row items-center justify-between gap-2 mb-3">
            <Text
              className="text-sm font-bold text-[#FFFDF8]"
              style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
            >
              {t('home.recentReportsTitle')}
            </Text>
            <View className="rounded-full bg-[#243330] border border-[#344743] px-2.5 py-0.5">
              <Text className="text-[11px] font-semibold text-[#65CFC6]">
                {stats.total} {t('home.kpiTotal')}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-4">
            {Platform.OS === 'web' ? (
              <View className="relative h-28 w-28 items-center justify-center shrink-0">
                {createElement(
                  'svg',
                  {
                    viewBox: '0 0 124 124',
                    width: 112,
                    height: 112,
                    style: { transform: 'rotate(-90deg)' },
                  },
                  createElement('circle', {
                    cx: 62,
                    cy: 62,
                    r: 50,
                    fill: 'none',
                    stroke: '#293835',
                    strokeWidth: 14,
                  }),
                  ...donutSegments.map((seg) =>
                    seg.count > 0
                      ? createElement('circle', {
                          key: seg.key,
                          cx: 62,
                          cy: 62,
                          r: 50,
                          fill: 'none',
                          stroke: seg.color,
                          strokeWidth: 14,
                          strokeLinecap: 'round',
                          strokeDasharray: `${seg.arc} ${circumference}`,
                          strokeDashoffset: seg.dashOffset,
                        })
                      : null
                  )
                )}
                <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                  <Text className="text-xl font-bold text-[#FFFDF8]">{stats.total}</Text>
                </View>
              </View>
            ) : null}

            <View className="flex-1 gap-1.5">
              {donutSegments.map((seg) => (
                <View
                  key={seg.key}
                  className="flex-row items-center justify-between gap-2 rounded-xl bg-[#212E2C] px-2.5 py-1.5"
                >
                  <View className="flex-row items-center gap-2">
                    <View
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <Text className="text-[11px] font-medium text-[#DCE7E3]" numberOfLines={1}>
                      {t(`status.${seg.key}`)}
                    </Text>
                  </View>
                  <Text className="text-[11px] font-bold text-[#FFFDF8]">{seg.count}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* Quick Action Bar */}
      <View className="flex-row flex-wrap gap-2 mb-5">
        <Button
          label={t('home.navCommunity')}
          variant="secondary"
          onPress={() => navigation.navigate('Community')}
        />
        <Button
          label={t('home.navNearby')}
          variant="secondary"
          onPress={() => navigation.navigate('Nearby')}
        />
        <Button
          label={t('home.navMyReports')}
          variant="secondary"
          onPress={() => navigation.navigate('MyReports')}
        />
        <Button
          label={t('home.navNotifications')}
          variant="secondary"
          onPress={() => navigation.navigate('Notifications')}
        />
        <Button
          label={t('home.navProfile')}
          variant="secondary"
          onPress={() => navigation.navigate('Profile')}
        />
      </View>

      {/* Recent Reports & Community Activity */}
      <View className="flex-col lg:flex-row gap-5">
        <View className="flex-1">
          <Card>
            <View className="flex-row items-center justify-between gap-2 mb-3">
              <Text className="text-base font-bold text-foreground">
                {t('home.recentReportsTitle')}
              </Text>
              <Pressable
                onPress={() => navigation.navigate('MyReports')}
                accessibilityRole="button"
                className={`min-h-[36px] justify-center ${
                  Platform.OS === 'web' ? 'cs-comic-btn-sm rounded-xl px-2.5' : ''
                }`}
              >
                <Text className="text-xs font-semibold text-primary">
                  {t('home.viewAllReports')}
                </Text>
              </Pressable>
            </View>

            {recentReports.length === 0 ? (
              <Text className="text-sm text-muted py-2">{t('home.noReportsYet')}</Text>
            ) : (
              <View className="gap-2.5">
                {recentReports.map((item) => {
                  const cat = categoriesById.get(item.category_id);
                  const catName = cat ? (isHindi ? cat.name_hi : cat.name_en) : '';
                  return (
                    <Pressable
                      key={item.my_report_id}
                      onPress={() => navigation.navigate('IssueDetail', { issueId: item.issue_id })}
                      accessibilityRole="button"
                      className="rounded-2xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5"
                    >
                      <View className="flex-row items-center justify-between gap-2 mb-1">
                        <Text className="text-xs font-semibold text-muted shrink" numberOfLines={1}>
                          {catName} • {formatShortDate(item.my_reported_at, isHindi)}
                        </Text>
                        <StatusBadge status={item.status} />
                      </View>
                      <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                        {item.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
        </View>

        <View className="flex-1">
          <Card>
            <View className="flex-row items-center justify-between gap-2 mb-3">
              <Text className="text-base font-bold text-foreground">
                {t('home.nearbyPreviewTitle')}
              </Text>
              <Pressable
                onPress={() => navigation.navigate('Nearby')}
                accessibilityRole="button"
                className={`min-h-[36px] justify-center ${
                  Platform.OS === 'web' ? 'cs-comic-btn-sm rounded-xl px-2.5' : ''
                }`}
              >
                <Text className="text-xs font-semibold text-primary">
                  {t('home.exploreNearby')}
                </Text>
              </Pressable>
            </View>

            {recentNearby.length === 0 ? (
              <Text className="text-sm text-muted py-2">{t('home.noNearbyYet')}</Text>
            ) : (
              <View className="gap-2.5">
                {recentNearby.map((item) => {
                  const cat = categoriesById.get(item.category_id);
                  const catName = cat ? (isHindi ? cat.name_hi : cat.name_en) : '';
                  return (
                    <Pressable
                      key={item.issue_id}
                      onPress={() => navigation.navigate('IssueDetail', { issueId: item.issue_id })}
                      accessibilityRole="button"
                      className="rounded-2xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5"
                    >
                      <View className="flex-row items-center justify-between gap-2 mb-1">
                        <Text className="text-xs font-semibold text-muted shrink" numberOfLines={1}>
                          {catName} •{' '}
                          {item.supporter_count === 1
                            ? t('duplicates.supportersSingle')
                            : t('duplicates.supportersPlural', { count: item.supporter_count })}
                        </Text>
                        <StatusBadge status={item.status} />
                      </View>
                      <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                        {item.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
        </View>
      </View>
    </CitizenShell>
  );
}
