import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { IssueStatus } from '../../lib/duplicates';

const STATUS_BADGE_STYLES: Record<
  IssueStatus,
  { container: string; dot: string; text: string }
> = {
  reported: {
    container: 'bg-[#EFE7D6] border-[#D9CEB7]',
    dot: 'bg-[#6E7D78]',
    text: 'text-[#303D3A]',
  },
  verified: {
    container: 'bg-[#E6ECFA] border-[#A9B6E8]',
    dot: 'bg-[#6478BD]',
    text: 'text-[#3B4B85]',
  },
  assigned: {
    container: 'bg-[#EDE4F6] border-[#C9B3E3]',
    dot: 'bg-[#7952A6]',
    text: 'text-[#59367B]',
  },
  in_progress: {
    container: 'bg-[#FAF0CE] border-[#F1D995]',
    dot: 'bg-[#C9962B]',
    text: 'text-[#7A5714]',
  },
  resolved: {
    container: 'bg-[#DCEFE4] border-[#9CD0B4]',
    dot: 'bg-[#286D67]',
    text: 'text-[#1D5C48]',
  },
  rejected: {
    container: 'bg-[#FBE4DF] border-[#E88D75]',
    dot: 'bg-[#E88D75]',
    text: 'text-[#963626]',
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
