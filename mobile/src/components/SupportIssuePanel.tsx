import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { submitSupportReport, type IssueStatus, type SubmitReportResult } from '../lib/duplicates';
import { mapSubmitError } from '../lib/reportErrors';
import { Banner, Button, FormSection, OptionPicker } from './ui';

interface SupportIssuePanelProps {
  issueId: string;
  issueTitle: string;
  status: IssueStatus;
  isOwnIssue: boolean;
  alreadySupported: boolean;
  peopleOptions: number[];
  actionLabel?: string;
  onSupported?: (result: SubmitReportResult, title: string) => void;
  onError?: (message: string) => void;
}

export function SupportIssuePanel({
  issueId,
  issueTitle,
  status,
  isOwnIssue,
  alreadySupported,
  peopleOptions,
  actionLabel,
  onSupported,
  onError,
}: SupportIssuePanelProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [urgency, setUrgency] = useState<1 | 2 | 3 | null>(null);
  const [peopleAffected, setPeopleAffected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isOpen =
    status === 'reported' ||
    status === 'verified' ||
    status === 'assigned' ||
    status === 'in_progress';

  if (isOwnIssue) {
    return <Banner variant="info" message={t('duplicates.ownIssueBadge')} className="mt-3" />;
  }

  if (alreadySupported) {
    return (
      <Banner variant="success" message={t('duplicates.alreadySupportedBadge')} className="mt-3" />
    );
  }

  if (!isOpen) {
    return null;
  }

  async function handleConfirm() {
    if (submitting) return;
    setSubmitting(true);
    setLocalError(null);
    try {
      const result = await submitSupportReport({
        issueId,
        urgency,
        peopleAffected,
      });
      setExpanded(false);
      onSupported?.(result, issueTitle);
    } catch (err) {
      const msg = t(mapSubmitError(err as { message?: string }));
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (!expanded) {
    return (
      <Button
        label={actionLabel || t('nearby.supportAction')}
        onPress={() => {
          setExpanded(true);
          setUrgency(null);
          setPeopleAffected(null);
          setLocalError(null);
        }}
        className="mt-3"
      />
    );
  }

  return (
    <View className="mt-3 rounded-md bg-background border border-border p-3.5">
      <Text className="text-sm font-bold text-foreground mb-2">
        {t('duplicates.supportPanelTitle')}
      </Text>

      {localError ? <Banner variant="error" message={localError} className="mb-2.5" /> : null}

      <FormSection title={t('duplicates.optionalUrgencyLabel')} className="mb-2.5">
        <OptionPicker
          mode="chips"
          value={urgency}
          onChange={(val) => setUrgency((prev) => (prev === val ? null : val))}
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
          value={peopleAffected}
          onChange={(val) => setPeopleAffected((prev) => (prev === val ? null : val))}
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
            onPress={() => setExpanded(false)}
            disabled={submitting}
          />
        </View>
        <View className="flex-1">
          <Button
            label={submitting ? t('duplicates.submittingSupport') : t('duplicates.confirmSupport')}
            onPress={() => void handleConfirm()}
            loading={submitting}
          />
        </View>
      </View>
    </View>
  );
}
