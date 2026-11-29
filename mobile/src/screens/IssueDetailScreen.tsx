import { createElement, useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CitizenShell } from '../components/CitizenShell';
import { PriorityBreakdownCard } from '../components/PriorityBreakdownCard';
import { SupportIssuePanel } from '../components/SupportIssuePanel';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
} from '../components/ui';
import {
  fetchCitizenIssueDetail,
  fetchCitizenMetadata,
  type CitizenCategory,
  type CitizenDepartment,
  type CitizenIssueHistoryItem,
  type CitizenIssueMediaItem,
  type CitizenPublicIssueDetail,
} from '../lib/citizenApi';
import type { IssueStatus } from '../lib/duplicates';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'IssueDetail'>;

const TIMELINE_STEPS: IssueStatus[] = [
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
];

export function IssueDetailScreen({ navigation, route }: Props) {
  const { issueId } = route.params;
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language === 'hi';

  const [loading, setLoading] = useState(true);
  const [notFoundOrDenied, setNotFoundOrDenied] = useState(false);
  const [backendReady, setBackendReady] = useState(true);

  const [issue, setIssue] = useState<CitizenPublicIssueDetail | null>(null);
  const [history, setHistory] = useState<CitizenIssueHistoryItem[]>([]);
  const [media, setMedia] = useState<CitizenIssueMediaItem[]>([]);

  const [categories, setCategories] = useState<CitizenCategory[]>([]);
  const [departments, setDepartments] = useState<CitizenDepartment[]>([]);
  const [peopleOptions, setPeopleOptions] = useState<number[]>([1, 5, 10, 25, 50, 100]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setNotFoundOrDenied(false);
    try {
      const [meta, detail] = await Promise.all([
        fetchCitizenMetadata(),
        fetchCitizenIssueDetail(issueId),
      ]);
      setCategories(meta.categories);
      setDepartments(meta.departments);
      setPeopleOptions(meta.peopleAffectedOptions);

      if (!detail.issue) {
        setNotFoundOrDenied(true);
        setIssue(null);
        setHistory([]);
        setMedia([]);
      } else {
        setIssue(detail.issue);
        setHistory(detail.history);
        setMedia(detail.media);
        setBackendReady(detail.backendReady);
      }
    } catch {
      setNotFoundOrDenied(true);
      setIssue(null);
      setHistory([]);
      setMedia([]);
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const category = useMemo(
    () => (issue ? categories.find((c) => c.id === issue.category_id) : undefined),
    [categories, issue]
  );

  const department = useMemo(
    () => (issue?.department_id ? departments.find((d) => d.id === issue.department_id) : undefined),
    [departments, issue]
  );

  function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat(isHindi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16);
    }
  }

  function actorRoleLabel(role: 'citizen' | 'admin' | 'authority'): string {
    if (role === 'admin') return t('common.admin');
    if (role === 'authority') return t('common.authority');
    return t('common.citizen');
  }

  function goBackSafe() {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Community');
    }
  }

  const reportMedia = media.filter((m) => m.purpose === 'report');
  const resolutionMedia = media.filter((m) => m.purpose === 'resolution');
  const currentStepIdx = issue ? TIMELINE_STEPS.indexOf(issue.status) : -1;

  return (
    <CitizenShell
      activeRoute="IssueDetail"
      onNavigate={(navRoute) => navigation.navigate(navRoute)}
      title={issue?.title ?? t('issueDetail.screenTitle')}
    >
      <View className="flex-row items-center justify-between gap-2 mb-4 flex-wrap">
        <Button label={t('common.back')} variant="secondary" onPress={goBackSafe} />
        <Button
          label={t('common.refresh')}
          variant="secondary"
          onPress={() => void loadDetail()}
        />
      </View>

      {loading ? (
        <LoadingState message={t('issueDetail.loadingDetail')} />
      ) : notFoundOrDenied || !issue ? (
        <Card className="p-6">
          <EmptyState message={t('issueDetail.unavailableTitle')} />
          <Text className="text-sm text-muted text-center mt-2 mb-4">
            {t('issueDetail.unavailableBody')}
          </Text>
          <View className="flex-row justify-center gap-2">
            <Button
              label={t('issueDetail.backToCommunity')}
              onPress={() => navigation.navigate('Community')}
            />
          </View>
        </Card>
      ) : (
        <View className="gap-4">
          {!backendReady ? (
            <Banner variant="warning" message={t('community.migrationNotice')} />
          ) : null}

          {feedback ? (
            <Banner variant={feedback.type} message={feedback.message} />
          ) : null}

          {issue.is_individual ? (
            <Banner variant="warning" message={t('nearby.privacyHidden')} />
          ) : null}

          {/* Header Summary Card */}
          <Card className="p-4">
            <View className="flex-row items-center justify-between gap-2 flex-wrap mb-2">
              <View className="flex-row items-center gap-2 flex-wrap">
                <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                  <Text className="text-xs font-medium text-muted">
                    {category ? (isHindi ? category.name_hi : category.name_en) : '—'}
                  </Text>
                </View>
                <View className="rounded-sm bg-surface-subtle border border-border-subtle px-2.5 py-1">
                  <Text className="text-xs font-medium text-foreground">
                    {department
                      ? isHindi
                        ? department.name_hi
                        : department.name_en
                      : t('myReports.unassigned')}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2 flex-wrap">
                <PriorityBadge level={issue.priority_level} score={issue.priority_score} />
                <StatusBadge status={issue.status} />
              </View>
            </View>

            <Text
              className="text-xl font-bold text-foreground mt-1"
              style={Platform.OS === 'web' ? { fontFamily: "'Fraunces', serif" } : undefined}
            >
              {issue.title}
            </Text>

            <View className="flex-row flex-wrap items-center gap-3 mt-2">
              <Text className="text-xs text-muted">
                {t('issueDetail.reportedOn', { date: formatDateTime(issue.created_at) })}
              </Text>
              <Text className="text-xs font-semibold text-foreground">
                • {t('duplicates.supportersPlural', { count: issue.supporter_count })}
              </Text>
              <Text className="text-xs text-muted">
                • {t('duplicates.peopleAffectedTotal', { count: issue.total_people_affected })}
              </Text>
            </View>

            <View className="mt-3 rounded-md bg-background border border-border-subtle p-3">
              <Text className="text-xs font-semibold text-muted uppercase mb-1">
                {t('issueDetail.descriptionTitle')}
              </Text>
              <Text className="text-sm text-foreground leading-5">
                {issue.description || t('myReports.noDescription')}
              </Text>
            </View>

            {!issue.is_individual && (issue.location_name || issue.locality) ? (
              <View className="mt-3 rounded-md bg-background border border-border-subtle p-3">
                <Text className="text-xs font-semibold text-muted uppercase mb-1">
                  {t('issueDetail.locationTitle')}
                </Text>
                <Text className="text-sm font-medium text-foreground">
                  {issue.location_name || issue.locality}
                </Text>
                {issue.locality && issue.location_name && issue.locality !== issue.location_name ? (
                  <Text className="text-xs text-muted mt-0.5">{issue.locality}</Text>
                ) : null}
              </View>
            ) : null}

            <SupportIssuePanel
              issueId={issue.issue_id}
              issueTitle={issue.title}
              status={issue.status}
              isOwnIssue={issue.is_own_issue}
              alreadySupported={issue.already_supported}
              peopleOptions={peopleOptions}
              actionLabel={t('nearby.supportAction')}
              onSupported={async (_res, title) => {
                setFeedback({
                  type: 'success',
                  message: t('duplicates.supportSuccessMessage', { title }),
                });
                await loadDetail();
              }}
            />
          </Card>

          {/* Priority Explanation Breakdown */}
          <PriorityBreakdownCard
            score={issue.priority_score}
            level={issue.priority_level}
            breakdown={issue.priority_breakdown}
          />

          {/* Resolution or Rejection Summary */}
          {issue.resolution_note ? (
            <Banner
              variant="success"
              message={`${t('myReports.resolutionNoteTitle')}: ${issue.resolution_note}`}
            />
          ) : null}
          {issue.rejection_reason ? (
            <Banner
              variant="error"
              message={`${t('myReports.rejectionReasonTitle')}: ${issue.rejection_reason}`}
            />
          ) : null}

          {/* Progress Track & Timeline */}
          <Card className="p-4">
            <Text className="text-sm font-bold text-foreground mb-3">
              {t('myReports.timelineTitle')}
            </Text>

            <View className="flex-row gap-1.5 mb-4">
              {TIMELINE_STEPS.map((step, idx) => {
                const done =
                  issue.status !== 'rejected' && currentStepIdx >= 0 && idx <= currentStepIdx;
                return (
                  <View key={step} className="flex-1">
                    <View
                      className={`h-2 rounded-full mb-1 ${
                        done ? 'bg-primary' : 'bg-surface-subtle'
                      }`}
                    />
                    <Text
                      className={`text-[10px] font-semibold ${
                        done ? 'text-foreground' : 'text-subtle'
                      }`}
                      numberOfLines={1}
                    >
                      {t(`status.${step}`)}
                    </Text>
                  </View>
                );
              })}
            </View>

            {history.length === 0 ? (
              <Text className="text-xs text-muted">{t('myReports.noHistory')}</Text>
            ) : (
              <View className="gap-2.5">
                {history.map((ev) => (
                  <View
                    key={ev.id}
                    className="rounded-md bg-background border border-border-subtle p-3"
                  >
                    <View className="flex-row items-center justify-between gap-2 flex-wrap">
                      <Text className="text-xs font-bold text-foreground">
                        {ev.from_status ? `${t(`status.${ev.from_status}`)} → ` : ''}
                        {t(`status.${ev.to_status}`)}
                      </Text>
                      <Text className="text-[11px] text-muted">{formatDateTime(ev.created_at)}</Text>
                    </View>
                    <Text className="text-[11px] text-muted mt-1">
                      {t('issueDetail.updatedByRole', { role: actorRoleLabel(ev.actor_role) })}
                    </Text>
                    {ev.note ? <Text className="text-xs text-foreground mt-1">{ev.note}</Text> : null}
                  </View>
                ))}
              </View>
            )}
          </Card>

          {/* Media: Citizen Photos & Resolution Photos */}
          <Card className="p-4">
            <Text className="text-sm font-bold text-foreground mb-3">
              {t('myReports.mediaTitle')}
            </Text>

            {media.length === 0 ? (
              <Text className="text-xs text-muted">{t('myReports.noMedia')}</Text>
            ) : (
              <View className="gap-4">
                {[
                  { list: reportMedia, tag: t('myReports.reportMediaTag') },
                  { list: resolutionMedia, tag: t('myReports.resolutionMediaTag') },
                ]
                  .filter((group) => group.list.length > 0)
                  .map((group) => (
                    <View key={group.tag} className="gap-2">
                      <Text className="text-xs font-bold text-primary">{group.tag}</Text>
                      <View className="gap-3">
                        {group.list.map((m) => (
                          <View
                            key={m.id}
                            className="rounded-md bg-background border border-border-subtle overflow-hidden"
                          >
                            {m.signedUrl && m.media_type === 'photo' ? (
                              <Pressable onPress={() => void Linking.openURL(m.signedUrl!)}>
                                <Image
                                  source={{ uri: m.signedUrl }}
                                  accessibilityLabel={`${group.tag} - ${issue.title}`}
                                  className="w-full h-56"
                                  resizeMode="cover"
                                />
                              </Pressable>
                            ) : m.signedUrl && m.media_type === 'video' ? (
                              Platform.OS === 'web' ? (
                                createElement('video', {
                                  src: m.signedUrl,
                                  controls: true,
                                  style: { width: '100%', maxHeight: 280, backgroundColor: '#000' },
                                })
                              ) : (
                                <View className="p-3">
                                  <Button
                                    label={t('issueDetail.openMedia')}
                                    variant="secondary"
                                    onPress={() => void Linking.openURL(m.signedUrl!)}
                                  />
                                </View>
                              )
                            ) : (
                              <View className="p-3">
                                <Text className="text-xs text-muted">
                                  {t('issueDetail.mediaProtected')}
                                </Text>
                              </View>
                            )}
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
              </View>
            )}
          </Card>
        </View>
      )}
    </CitizenShell>
  );
}
