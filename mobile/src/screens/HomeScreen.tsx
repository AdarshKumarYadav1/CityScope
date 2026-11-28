import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Button, Card, Screen } from '../components/ui';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { profile, session, signOut } = useAuth();

  const displayName = profile?.full_name || session?.user.email || t('common.citizen');
  const roleText = profile?.role === 'admin' ? t('common.admin') : t('common.citizen');

  return (
    <Screen centered>
      <View className="flex-row items-center justify-between gap-2 mb-6 flex-wrap">
        <Text className="text-sm font-semibold text-foreground shrink">
          {t('common.appName')}
        </Text>
        <LanguageSwitcher />
      </View>

      <Card>
        <Text className="text-xl font-bold text-foreground">
          {t('home.welcome', { name: displayName })}
        </Text>
        <Text className="text-sm font-medium text-muted mt-1.5">
          {t('home.roleLabel', { role: roleText })}
        </Text>
        <Text className="text-sm text-muted mt-3">{t('home.placeholderNote')}</Text>

        <Button
          label={t('home.reportIssue')}
          onPress={() => navigation.navigate('Report')}
          className="mt-5"
        />

        <Button
          label={t('common.logout')}
          variant="secondary"
          onPress={() => void signOut()}
          className="mt-3"
        />
      </Card>
    </Screen>
  );
}
