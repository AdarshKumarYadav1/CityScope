import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CommunityIcon } from './CommunityIcon';
import { getUserInitials } from './UserProfilePanel';

interface PostComposerProps {
  userName: string;
  onStartReport: () => void;
}

export function PostComposer({ userName, onStartReport }: PostComposerProps) {
  const { t } = useTranslation();
  const initials = getUserInitials(userName);
  const glassClass = Platform.OS === 'web' ? 'cs-glass-card' : 'bg-surface';
  const webBtnClass = Platform.OS === 'web' ? 'cs-comic-btn-sm' : '';

  return (
    <View className={`rounded-3xl ${glassClass} border border-border-subtle p-4 mb-4`}>
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 rounded-full bg-olive-soft border border-olive-border items-center justify-center shrink-0">
          <Text className="text-xs font-bold text-olive">{initials}</Text>
        </View>

        <Pressable
          onPress={onStartReport}
          accessibilityRole="button"
          accessibilityLabel={t('community.composerPlaceholder')}
          className="flex-1 min-h-[44px] rounded-full bg-surface-subtle/85 border border-border-subtle px-4 py-2.5 justify-center active:opacity-85"
        >
          <Text className="text-sm text-muted" numberOfLines={1}>
            {t('community.composerPlaceholder')}
          </Text>
        </Pressable>
      </View>

      <View className="mt-3 pt-3 border-t border-border-subtle flex-row items-center justify-between gap-2 flex-wrap">
        <View className="flex-row items-center gap-2 flex-wrap">
          <Pressable
            onPress={onStartReport}
            accessibilityRole="button"
            className="min-h-[36px] rounded-lg px-2.5 py-1.5 flex-row items-center gap-1.5 bg-transparent hover:bg-surface-subtle/70 active:opacity-80"
          >
            <CommunityIcon name="photo" size={15} color="#73693D" />
            <Text className="text-xs font-semibold text-foreground">{t('community.addPhoto')}</Text>
          </Pressable>

          <View className="h-4 w-[1px] bg-border-subtle" />

          <Pressable
            onPress={onStartReport}
            accessibilityRole="button"
            className="min-h-[36px] rounded-lg px-2.5 py-1.5 flex-row items-center gap-1.5 bg-transparent hover:bg-surface-subtle/70 active:opacity-80"
          >
            <CommunityIcon name="pin" size={15} color="#286D67" />
            <Text className="text-xs font-semibold text-foreground">
              {t('community.addLocation')}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={onStartReport}
          accessibilityRole="button"
          className={`${webBtnClass} min-h-[36px] rounded-2xl bg-olive px-3.5 py-1.5 flex-row items-center gap-1.5 active:opacity-85`}
        >
          <CommunityIcon name="report" size={14} color="#FFFDF9" />
          <Text className="text-xs font-semibold text-primary-foreground">
            {t('home.reportIssue')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
