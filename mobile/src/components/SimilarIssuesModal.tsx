import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  submitSupportReport,
  type SimilarIssueMatch,
  type SubmitReportResult,
} from '../lib/duplicates';
import { mapSubmitError } from '../lib/reportErrors';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  FormSection,
  LoadingState,
  OptionPicker,
  StatusBadge,
} from './ui';

export interface SimilarCategoryInfo {
  id: string;
  name_en: string;
  name_hi: string;
  is_individual?: boolean;
}

interface SimilarIssuesModalProps {
  visible: boolean;
  issues: SimilarIssueMatch[];
  categoriesById: Map<string, SimilarCategoryInfo>;
  peopleAffectedOptions: number[];
  loading?: boolean;
  submittingNewIssue?: boolean;
  onClose: () => void;
  onDifferentIssue: () => void;
  onSupportComplete: (result: SubmitReportResult) => void;
}

export function SimilarIssuesModal({
  visible,
  issues,
  categoriesById,
  peopleAffectedOptions,
  loading = false,
  submittingNewIssue = false,
  onClose,
  onDifferentIssue,
  onSupportComplete,
}: SimilarIssuesModalProps) {
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language === 'hi';

  const [supportingIssueId, setSupportingIssueId] = useState<string | null>(null);
  const [supportUrgency, setSupportUrgency] = useState<1 | 2 | 3 | null>(null);
  const [supportPeopleAffected, setSupportPeopleAffected] = useState<number | null>(null);
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportErrorKey, setSupportErrorKey] = useState<string | null>(null);
  const [supportedIssueIds, setSupportedIssueIds] = useState<string[]>([]);
  const [successData, setSuccessData] = useState<{
    issue: SimilarIssueMatch;
    result: SubmitReportResult;
  } | null>(null);

  const submittingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setSupportingIssueId(null);
      setSupportUrgency(null);
      setSupportPeopleAffected(null);
      setSubmittingSupport(false);
      setSupportErrorKey(null);
      setSupportedIssueIds([]);
      setSuccessData(null);
      submittingRef.current = false;
    }
  }, [visible, issues]);

  function openSupportPanel(issueId: string) {
    setSupportingIssueId(issueId);
    setSupportUrgency(null);
    setSupportPeopleAffected(null);
    setSupportErrorKey(null);
  }

  async function handleConfirmSupport(issue: SimilarIssueMatch) {
    if (submittingRef.current || submittingSupport || submittingNewIssue) return;
    if (issue.is_own_issue || issue.already_supported || supportedIssueIds.includes(issue.issue_id)) {
      return;
    }

    submittingRef.current = true;
    setSubmittingSupport(true);
    setSupportErrorKey(null);

    try {
      const result = await submitSupportReport({
        issueId: issue.issue_id,
        urgency: supportUrgency,
        peopleAffected: supportPeopleAffected,
      });

      setSupportedIssueIds((prev) =>
        prev.includes(issue.issue_id) ? prev : [...prev, issue.issue_id]
      );
      setSupportingIssueId(null);
      setSuccessData({ issue, result });
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message ?? '';
      if (msg.includes('ERR_ALREADY_SUPPORTED')) {
        setSupportedIssueIds((prev) =>
          prev.includes(issue.issue_id) ? prev : [...prev, issue.issue_id]
        );
        setSupportingIssueId(null);
      }
      setSupportErrorKey(mapSubmitError(err as { message?: string }));
    } finally {
      setSubmittingSupport(false);
      submittingRef.current = false;
    }
  }

  function formatSupportersLabel(count: number): string {
    if (count <= 0) return t('duplicates.supportersZero');
    if (count === 1) return t('duplicates.supportersSingle');
    return t('duplicates.supportersPlural', { count });
  }

  function formatReportsLabel(count: number): string {
    if (count <= 1) return t('duplicates.totalReportsSingle');
    return t('duplicates.totalReportsPlural', { count });
  }

  const hasIndividualMatches = issues.some((item) => item.is_individual);
  const busy = submittingSupport || submittingNewIssue;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={() => {
        if (!busy && !successData) {
          onClose();
        } else if (successData) {
          onSupportComplete(successData.result);
        }
      }}
    >
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom', 'left', 'right']}>
        <View className="flex-row items-center justify-between gap-2 px-5 py-3.5 bg-surface border-b border-border-subtle">
          {!successData ? (
            <Pressable
              onPress={onClose}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('duplicates.editReport')}
              className="min-h-[44px] min-w-[44px] justify-center pr-2"
            >
              <Text className="text-sm font-semibold text-foreground">
                {t('duplicates.editReport')}
              </Text>
            </Pressable>
          ) : (
            <View className="w-11" />
          )}
          <Text className="text-lg font-bold text-foreground flex-1 text-center">
            {t('duplicates.screenTitle')}
          </Text>
          <View className="w-11" />
        </View>

        {loading ? (
          <LoadingState message={t('duplicates.loadingIssues')} />
        ) : successData ? (
          <View className="flex-1 justify-center px-5 py-6">
            <Card>
              <Banner
                variant="success"
                message={t('duplicates.supportSuccessTitle')}
                className="mb-4"
              />
              <Text className="text-lg font-bold text-foreground">
                {t('duplicates.supportSuccessMessage', { title: successData.issue.title })}
              </Text>
              <Text className="text-sm text-muted mt-2">
                {t('duplicates.updatedSupporters', {
                  supporters: successData.result.supporter_count,
                  reports: successData.result.report_count,
                })}
              </Text>
              <Button
                label={t('duplicates.backToHome')}
                onPress={() => onSupportComplete(successData.result)}
                className="mt-5"
              />
            </Card>
          </View>
        ) : (
          <View className="flex-1">
            <ScrollView
              className="flex-1"
              contentContainerClassName="px-5 py-5 pb-8"
              keyboardShouldPersistTaps="handled"
            >
              <Text className="text-sm text-muted mb-2">{t('duplicates.subtitle')}</Text>

              {issues.length > 0 ? (
                <Text className="text-sm font-semibold text-foreground mb-3">
                  {issues.length === 1
                    ? t('duplicates.matchSummarySingle')
                    : t('duplicates.matchSummaryPlural', { count: issues.length })}
                </Text>
              ) : null}

              {hasIndividualMatches ? (
                <Banner
                  variant="warning"
                  message={`${t('duplicates.privacyNoticeTitle')}: ${t('duplicates.privacyMatchNote')}`}
                  className="mb-4"
                />
              ) : null}

              {supportErrorKey && !supportingIssueId ? (
                <Banner variant="error" message={t(supportErrorKey)} className="mb-4" />
              ) : null}

              {issues.length === 0 ? (
                <EmptyState message={t('duplicates.emptyState')} />
              ) : (
                issues.map((issue) => {
                  const category = categoriesById.get(issue.category_id);
                  const categoryLabel = category
                    ? isHindi
                      ? category.name_hi
                      : category.name_en
                    : '';
                  const alreadySupported =
                    issue.already_supported || supportedIssueIds.includes(issue.issue_id);
                  const isSupportingThis = supportingIssueId === issue.issue_id;

                  return (
                    <Card key={issue.issue_id} className="mb-3.5 p-4">
                      <View className="flex-row items-center justify-between gap-2 flex-wrap">
                        {categoryLabel ? (
                          <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                            <Text className="text-xs font-medium text-muted">{categoryLabel}</Text>
                          </View>
                        ) : (
                          <View />
                        )}
                        <StatusBadge status={issue.status} />
                      </View>

                      <Text className="text-base font-bold text-foreground mt-2.5">
                        {issue.title}
                      </Text>

                      <View className="flex-row flex-wrap items-center gap-2 mt-2.5">
                        <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                          <Text className="text-xs font-semibold text-foreground">
                            {formatSupportersLabel(issue.supporter_count)}
                          </Text>
                        </View>
                        <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                          <Text className="text-xs text-muted">
                            {formatReportsLabel(issue.report_count)}
                          </Text>
                        </View>
                        <View className="rounded-sm bg-background border border-border-subtle px-2.5 py-1">
                          <Text className="text-xs text-muted">
                            {t('duplicates.peopleAffectedTotal', {
                              count: issue.total_people_affected,
                            })}
                          </Text>
                        </View>
                        {issue.is_title_similar ? (
                          <View className="rounded-sm bg-info-bg border border-info-border px-2.5 py-1">
                            <Text className="text-xs font-semibold text-info">
                              {t('duplicates.similarTitleBadge')}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {issue.is_individual ? (
                        <View className="mt-3 rounded-md bg-warning-bg border border-warning-border px-3 py-2">
                          <Text className="text-xs text-warning">
                            {t('duplicates.privacyMatchNote')}
                          </Text>
                        </View>
                      ) : (
                        <View className="mt-3 flex-row flex-wrap items-center gap-2">
                          {issue.distance_meters !== null ? (
                            <Text className="text-xs font-medium text-foreground">
                              {issue.distance_meters < 10
                                ? t('duplicates.distanceVeryClose')
                                : t('duplicates.distanceMeters', {
                                    meters: Math.round(issue.distance_meters),
                                  })}
                            </Text>
                          ) : null}
                          {issue.distance_meters !== null && issue.locality ? (
                            <Text className="text-xs text-muted">•</Text>
                          ) : null}
                          {issue.locality ? (
                            <Text className="text-xs text-muted">{issue.locality}</Text>
                          ) : null}
                        </View>
                      )}

                      {issue.is_own_issue ? (
                        <Banner
                          variant="info"
                          message={t('duplicates.ownIssueBadge')}
                          className="mt-3"
                        />
                      ) : alreadySupported ? (
                        <Banner
                          variant="success"
                          message={t('duplicates.alreadySupportedBadge')}
                          className="mt-3"
                        />
                      ) : isSupportingThis ? (
                        <View className="mt-3.5 rounded-md bg-background border border-border p-3.5">
                          <Text className="text-sm font-bold text-foreground">
                            {t('duplicates.supportPanelTitle')}
                          </Text>
                          <Text className="text-xs text-muted mt-1">
                            {t('duplicates.supportPanelSubtitle')}
                          </Text>
                          <Text className="text-xs text-muted mt-1.5 mb-3">
                            {t('duplicates.optionalHint')}
                          </Text>

                          {supportErrorKey ? (
                            <Banner
                              variant="error"
                              message={t(supportErrorKey)}
                              className="mb-3"
                            />
                          ) : null}

                          <FormSection title={t('duplicates.optionalUrgencyLabel')} className="mb-3">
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

                          <FormSection
                            title={t('duplicates.optionalPeopleAffectedLabel')}
                            className="mb-3"
                          >
                            <OptionPicker
                              mode="chips"
                              value={supportPeopleAffected}
                              onChange={(val) =>
                                setSupportPeopleAffected((prev) => (prev === val ? null : val))
                              }
                              options={peopleAffectedOptions.map((opt) => ({
                                value: opt,
                                label: String(opt),
                              }))}
                            />
                          </FormSection>

                          <View className="flex-row gap-2 mt-1">
                            <View className="flex-1">
                              <Button
                                label={t('common.cancel')}
                                variant="secondary"
                                onPress={() => {
                                  setSupportingIssueId(null);
                                  setSupportErrorKey(null);
                                }}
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
                                disabled={submittingNewIssue}
                              />
                            </View>
                          </View>
                        </View>
                      ) : (
                        <Button
                          label={t('duplicates.iFaceThisToo')}
                          onPress={() => openSupportPanel(issue.issue_id)}
                          disabled={busy}
                          className="mt-3"
                        />
                      )}
                    </Card>
                  );
                })
              )}
            </ScrollView>

            <View className="px-5 py-4 bg-surface border-t border-border-subtle">
              <Text className="text-xs text-muted text-center mb-2">
                {t('duplicates.differentIssueHint')}
              </Text>
              <Button
                label={t('duplicates.differentIssue')}
                variant="secondary"
                onPress={onDifferentIssue}
                loading={submittingNewIssue}
                disabled={busy}
              />
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
