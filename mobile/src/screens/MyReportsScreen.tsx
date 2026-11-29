import { createElement, useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { CitizenShell } from '../components/CitizenShell';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  LoadingState,
  OptionPicker,
  StatusBadge,
  TextField,
} from '../components/ui';
import {
  fetchCitizenIssueDetail,
  fetchCitizenMetadata,
  fetchMyReportedIssues,
  type CitizenCategory,
  type CitizenDepartment,
  type CitizenIssueHistoryItem,
  type CitizenIssueMediaItem,
  type MyReportedIssue,
} from '../lib/citizenApi';
import type { IssueStatus } from '../lib/duplicates';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'MyReports'>;

export function MyReportsScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const isHindi = i18n.language === 'hi';

  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(true);
  const [items, setItems] = useState<MyReportedIssue[]>([]);
  const [categories, setCategories] = useState<CitizenCategory[]>([]);
  const [departments, setDepartments] = useState<CitizenDepartment[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | IssueStatus>('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'original' | 'support'>('all');

  const [selected, setSelected] = useState<MyReportedIssue | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [history, setHistory] = useState<CitizenIssueHistoryItem[]>([]);
  const [mediaItems, setMediaItems] = useState<CitizenIssueMediaItem[]>([]);

  const loadReports = useCallback(async () => {
    if (!session?.user) return;
    setLoading(true);
    setErrorKey(null);
    try {
      const [meta, myRes] = await Promise.all([
        fetchCitizenMetadata(),
        fetchMyReportedIssues(session.user.id),
      ]);
      setCategories(meta.categories);
      setDepartments(meta.departments);
      setItems(myRes.items);
      setBackendReady(myRes.backendReady);
    } catch {
      setErrorKey('auth.networkError');
    } finally {
      setLoading(false);
    }
  }, [session?.user]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const departmentsById = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (kindFilter !== 'all' && item.my_report_kind !== kindFilter) return false;
      if (q) {
        const cat = categoriesById.get(item.category_id);
        const hay = [
          item.title,
          item.locality ?? '',
          item.issue_id,
          cat ? (isHindi ? cat.name_hi : cat.name_en) : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, kindFilter, search, categoriesById, isHindi]);

  async function openDetail(item: MyReportedIssue) {
    setSelected(item);
    setDetailLoading(true);
    setHistory([]);
    setMediaItems([]);
    try {
      const detail = await fetchCitizenIssueDetail(item.issue_id);
      setHistory(detail.history);
      setMediaItems(detail.media);
    } catch {
      // Keep basic card fields visible even if detail sub-query fails
    } finally {
      setDetailLoading(false);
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
      activeRoute="MyReports"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('myReports.screenTitle')}
    >
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <View className="flex-1 min-w-[200px]">
          <Text className="text-2xl font-bold text-foreground">{t('myReports.screenTitle')}</Text>
          <Text className="text-sm text-muted mt-1">{t('myReports.subtitle')}</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Button
            label={t('common.refresh')}
            variant="secondary"
            onPress={() => void loadReports()}
          />
          <Button
            label={t('home.reportIssue')}
            onPress={() => navigation.navigate('Report')}
          />
        </View>
      </View>

      {!backendReady ? (
        <Banner variant="warning" message={t('home.migrationNotice')} className="mb-4" />
      ) : null}

      {errorKey ? (
        <Banner variant="error" message={t(errorKey)} className="mb-4" />
      ) : null}

      <Card className="mb-4 p-4">
        <TextField
          label={t('common.search')}
          value={search}
          onChangeText={setSearch}
          placeholder={t('myReports.searchPlaceholder')}
        />

        <View className="gap-2.5">
          <OptionPicker
            mode="chips"
            value={kindFilter}
            onChange={setKindFilter}
            options={[
              { value: 'all' as const, label: t('myReports.filterAllKinds') },
              { value: 'original' as const, label: t('myReports.filterOriginal') },
              { value: 'support' as const, label: t('myReports.filterSupport') },
            ]}
          />
          <OptionPicker
            mode="chips"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all' as const, label: t('common.allStatuses') },
              { value: 'reported' as const, label: t('status.reported') },
              { value: 'verified' as const, label: t('status.verified') },
              { value: 'assigned' as const, label: t('status.assigned') },
              { value: 'in_progress' as const, label: t('status.in_progress') },
              { value: 'resolved' as const, label: t('status.resolved') },
              { value: 'rejected' as const, label: t('status.rejected') },
            ]}
          />
        </View>
      </Card>

      {loading ? (
        <LoadingState message={t('common.loading')} />
      ) : items.length === 0 ? (
        <EmptyState message={t('home.noReportsYet')} />
      ) : filtered.length === 0 ? (
        <EmptyState message={t('myReports.emptyFiltered')} />
      ) : (
        <View className="gap-3">
          {filtered.map((item) => {
            const cat = categoriesById.get(item.category_id);
            const dept = item.department_id ? departmentsById.get(item.department_id) : null;
            return (
              <Pressable
                key={item.my_report_id}
                onPress={() => void openDetail(item)}
                accessibilityRole="button"
              >
                <Card className="p-4">
                  <View className="flex-row items-center justify-between gap-2 flex-wrap">
                    <View className="flex-row items-center gap-2 flex-wrap">
                      <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                        <Text className="text-xs font-medium text-muted">
                          {cat ? (isHindi ? cat.name_hi : cat.name_en) : '—'}
                        </Text>
                      </View>
                      <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                        <Text className="text-xs font-semibold text-foreground">
                          {item.my_report_kind === 'original'
                            ? t('myReports.submittedKind')
                            : t('myReports.supportedKind')}
                        </Text>
                      </View>
                    </View>
                    <StatusBadge status={item.status} />
                  </View>

                  <Text className="text-base font-bold text-foreground mt-2.5">{item.title}</Text>

                  <View className="flex-row flex-wrap items-center gap-3 mt-2">
                    <Text className="text-xs text-muted">{formatDate(item.my_reported_at)}</Text>
                    {item.locality ? (
                      <Text className="text-xs text-muted">• {item.locality}</Text>
                    ) : null}
                    {dept ? (
                      <Text className="text-xs font-medium text-primary">
                        • {isHindi ? dept.name_hi : dept.name_en}
                      </Text>
                    ) : null}
                  </View>

                  <Text className="text-xs font-medium text-muted mt-2">
                    {t('myReports.communitySupporters', {
                      supporters: item.supporter_count,
                      affected: item.total_people_affected,
                    })}
                  </Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Report Detail Modal */}
      <Modal
        visible={Boolean(selected)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setSelected(null)}
      >
        <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom', 'left', 'right']}>
          <View className="flex-row items-center justify-between px-5 py-3.5 bg-surface border-b border-border-subtle">
            <Text className="text-lg font-bold text-foreground flex-1 pr-3" numberOfLines={1}>
              {selected?.title ?? t('myReports.screenTitle')}
            </Text>
            <Pressable
              onPress={() => setSelected(null)}
              accessibilityRole="button"
              className="min-h-[44px] min-w-[44px] px-3 rounded-md border border-border bg-surface items-center justify-center"
            >
              <Text className="text-sm font-semibold text-foreground">{t('common.close')}</Text>
            </Pressable>
          </View>

          {selected ? (
            <ScrollView className="flex-1" contentContainerClassName="p-5 gap-4 max-w-4xl w-full mx-auto">
              <Card>
                <View className="flex-row items-center justify-between gap-2 flex-wrap mb-3">
                  <StatusBadge status={selected.status} />
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xs text-muted">{formatDate(selected.created_at)}</Text>
                    <Button
                      label={t('community.viewDetails')}
                      variant="secondary"
                      onPress={() => {
                        const targetId = selected.issue_id;
                        setSelected(null);
                        navigation.navigate('IssueDetail', { issueId: targetId });
                      }}
                    />
                  </View>
                </View>

                <Text className="text-xl font-bold text-foreground">{selected.title}</Text>

                <View className="mt-3 gap-2">
                  <Text className="text-xs text-muted">
                    {t('myReports.departmentLabel')}:{' '}
                    <Text className="font-semibold text-foreground">
                      {selected.department_id && departmentsById.get(selected.department_id)
                        ? isHindi
                          ? departmentsById.get(selected.department_id)!.name_hi
                          : departmentsById.get(selected.department_id)!.name_en
                        : t('myReports.unassigned')}
                    </Text>
                  </Text>

                  <Text className="text-xs text-muted">
                    {t('myReports.communitySupporters', {
                      supporters: selected.supporter_count,
                      affected: selected.total_people_affected,
                    })}
                  </Text>

                  {selected.location_name || selected.locality ? (
                    <Text className="text-xs text-muted">
                      {selected.location_name || selected.locality}
                    </Text>
                  ) : selected.is_individual ? (
                    <Banner
                      variant="warning"
                      message={t('nearby.privacyHidden')}
                      className="mt-1"
                    />
                  ) : null}
                </View>

                <View className="mt-4 pt-3 border-t border-border-subtle">
                  <Text className="text-xs font-semibold text-muted mb-1">
                    {t('myReports.yourDescription')}
                  </Text>
                  <Text className="text-sm text-foreground">
                    {selected.my_description || t('myReports.noDescription')}
                  </Text>
                </View>

                {selected.resolution_note ? (
                  <View className="mt-4 rounded-md bg-success-bg border border-success-border p-3">
                    <Text className="text-xs font-bold text-success mb-1">
                      {t('myReports.resolutionNoteTitle')}
                    </Text>
                    <Text className="text-sm text-foreground">{selected.resolution_note}</Text>
                  </View>
                ) : null}

                {selected.rejection_reason ? (
                  <View className="mt-4 rounded-md bg-danger-bg border border-danger-border p-3">
                    <Text className="text-xs font-bold text-danger mb-1">
                      {t('myReports.rejectionReasonTitle')}
                    </Text>
                    <Text className="text-sm text-foreground">{selected.rejection_reason}</Text>
                  </View>
                ) : null}
              </Card>

              <Card>
                <Text className="text-base font-bold text-foreground mb-3">
                  {t('myReports.timelineTitle')}
                </Text>
                {detailLoading ? (
                  <Text className="text-xs text-muted">{t('myReports.loadingDetail')}</Text>
                ) : history.length === 0 ? (
                  <Text className="text-xs text-muted">{t('myReports.noHistory')}</Text>
                ) : (
                  <View className="gap-2.5">
                    {history.map((entry) => (
                      <View
                        key={entry.id}
                        className="rounded-md border border-border-subtle bg-background p-3"
                      >
                        <View className="flex-row items-center justify-between gap-2 flex-wrap">
                          <Text className="text-xs font-bold text-foreground">
                            {entry.from_status ? `${t(`status.${entry.from_status}`)} → ` : ''}
                            {t(`status.${entry.to_status}`)}
                          </Text>
                          <Text className="text-xs text-muted">{formatDate(entry.created_at)}</Text>
                        </View>
                        {entry.note ? (
                          <Text className="text-xs text-muted mt-1">{entry.note}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}
              </Card>

              <Card>
                <Text className="text-base font-bold text-foreground mb-3">
                  {t('myReports.mediaTitle')}
                </Text>
                {detailLoading ? (
                  <Text className="text-xs text-muted">{t('myReports.loadingDetail')}</Text>
                ) : mediaItems.length === 0 ? (
                  <Text className="text-xs text-muted">{t('myReports.noMedia')}</Text>
                ) : (
                  <View className="gap-3">
                    {mediaItems.map((m) => (
                      <View
                        key={m.id}
                        className="rounded-md border border-border-subtle bg-background overflow-hidden"
                      >
                        <View className="px-3 py-2 border-b border-border-subtle flex-row items-center justify-between">
                          <Text className="text-xs font-semibold text-foreground">
                            {m.purpose === 'resolution'
                              ? t('myReports.resolutionMediaTag')
                              : t('myReports.reportMediaTag')}
                          </Text>
                          {m.signedUrl ? (
                            <Pressable
                              onPress={() => void Linking.openURL(m.signedUrl!)}
                              accessibilityRole="link"
                            >
                              <Text className="text-xs font-semibold text-primary underline">
                                {m.media_type.toUpperCase()}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                        {m.signedUrl && m.media_type === 'photo' ? (
                          <Image
                            source={{ uri: m.signedUrl }}
                            style={{ width: '100%', height: 220 }}
                            resizeMode="cover"
                          />
                        ) : m.signedUrl && m.media_type === 'video' && Platform.OS === 'web' ? (
                          createElement('video', {
                            src: m.signedUrl,
                            controls: true,
                            style: { width: '100%', maxHeight: 260, backgroundColor: '#000' },
                          })
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}
              </Card>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </CitizenShell>
  );
}
