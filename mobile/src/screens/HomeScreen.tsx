import { useCallback, useEffect, useMemo, useState } from 'react';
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
    return { total, open, resolved, supported };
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

      <Card className="mb-5">
        <View className="flex-col md:flex-row md:items-center md:justify-between gap-4">
          <View className="flex-1">
            <Text className="text-2xl font-bold text-foreground">
              {t('home.welcome', { name: displayName })}
            </Text>
            <Text className="text-sm font-medium text-muted mt-1">
              {t('home.roleLabel', { role: roleText })}
            </Text>
            <Text className="text-sm text-muted mt-2">{t('home.placeholderNote')}</Text>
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
      </Card>

      {/* Dashboard KPI Grid */}
      <View className="flex-row flex-wrap gap-3 mb-5">
        <Card className="flex-1 min-w-[140px]">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('home.kpiTotal')}
          </Text>
          <Text className="text-2xl font-bold text-foreground mt-1">{stats.total}</Text>
        </Card>
        <Card className="flex-1 min-w-[140px]">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('home.kpiOpen')}
          </Text>
          <Text className="text-2xl font-bold text-warning mt-1">{stats.open}</Text>
        </Card>
        <Card className="flex-1 min-w-[140px]">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('home.kpiResolved')}
          </Text>
          <Text className="text-2xl font-bold text-success mt-1">{stats.resolved}</Text>
        </Card>
        <Card className="flex-1 min-w-[140px]">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('home.kpiSupported')}
          </Text>
          <Text className="text-2xl font-bold text-primary mt-1">{stats.supported}</Text>
        </Card>
      </View>

      {/* Quick Action Bar for Native & Mobile Browsers */}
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
                className="min-h-[36px] justify-center"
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
                      className="rounded-lg border border-border-subtle bg-surface-subtle/50 px-3 py-2.5"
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
                className="min-h-[36px] justify-center"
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
                      className="rounded-lg border border-border-subtle bg-surface-subtle/50 px-3 py-2.5"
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
