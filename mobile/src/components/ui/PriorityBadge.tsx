import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PriorityLevel } from '../../lib/citizenApi';

const PRIORITY_STYLES: Record<
  PriorityLevel,
  { container: string; dot: string; text: string }
> = {
  critical: {
    container: 'bg-[#FBE4DF] border-[#E88D75]',
    dot: 'bg-[#D95D48]',
    text: 'text-[#963626]',
  },
  high: {
    container: 'bg-[#FCE9D8] border-[#E8A975]',
    dot: 'bg-[#D97724]',
    text: 'text-[#9A4B16]',
  },
  medium: {
    container: 'bg-[#FAF0CE] border-[#F1D995]',
    dot: 'bg-[#C9962B]',
    text: 'text-[#7A5714]',
  },
  low: {
    container: 'bg-[#DCEFE4] border-[#9CD0B4]',
    dot: 'bg-[#286D67]',
    text: 'text-[#1D5C48]',
  },
};

export function PriorityBadge({
  level,
  score,
}: {
  level: PriorityLevel | null | undefined;
  score?: number | null;
}) {
  const { t } = useTranslation();
  if (!level) return null;

  const styles = PRIORITY_STYLES[level] ?? PRIORITY_STYLES.low;

  return (
    <View
      className={`flex-row items-center gap-1.5 rounded-sm border px-2.5 py-1 ${styles.container}`}
    >
      <View className={`h-2 w-2 rounded-full ${styles.dot}`} />
      <Text className={`text-xs font-semibold ${styles.text}`}>
        {t(`priority.${level}`)}
        {typeof score === 'number' && Number.isFinite(score) ? ` · ${Math.round(score)}` : ''}
      </Text>
    </View>
  );
}
