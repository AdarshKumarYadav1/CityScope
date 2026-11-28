import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { IssueStatus } from '../../lib/duplicates';

const STATUS_BADGE_STYLES: Record<
  IssueStatus,
  { container: string; dot: string; text: string }
> = {
  reported: {
    container: 'bg-slate-100 border-slate-200',
    dot: 'bg-slate-500',
    text: 'text-slate-700',
  },
  verified: {
    container: 'bg-sky-50 border-sky-200',
    dot: 'bg-sky-600',
    text: 'text-sky-700',
  },
  assigned: {
    container: 'bg-indigo-50 border-indigo-200',
    dot: 'bg-indigo-600',
    text: 'text-indigo-700',
  },
  in_progress: {
    container: 'bg-amber-50 border-amber-200',
    dot: 'bg-amber-500',
    text: 'text-amber-800',
  },
  resolved: {
    container: 'bg-emerald-50 border-emerald-200',
    dot: 'bg-emerald-600',
    text: 'text-emerald-700',
  },
  rejected: {
    container: 'bg-rose-50 border-rose-200',
    dot: 'bg-rose-600',
    text: 'text-rose-700',
  },
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { t } = useTranslation();
  const styles = STATUS_BADGE_STYLES[status] ?? STATUS_BADGE_STYLES.reported;

  return (
    <View
      className={`flex-row items-center gap-1.5 rounded-sm border px-2.5 py-1 ${styles.container}`}
    >
      <View className={`h-2 w-2 rounded-full ${styles.dot}`} />
      <Text className={`text-xs font-semibold ${styles.text}`}>{t(`status.${status}`)}</Text>
    </View>
  );
}
