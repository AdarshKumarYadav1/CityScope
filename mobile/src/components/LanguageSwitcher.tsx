import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { changeLanguage } = useAuth();
  const currentLang = i18n.language === 'hi' ? 'hi' : 'en';

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('common.language')}
      className="flex-row rounded-md border border-border-subtle bg-surface p-1 gap-1"
    >
      <Pressable
        onPress={() => void changeLanguage('en')}
        accessibilityRole="radio"
        accessibilityLabel={t('common.english')}
        accessibilityState={{ selected: currentLang === 'en' }}
        className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-sm items-center justify-center ${
          currentLang === 'en' ? 'bg-primary' : 'bg-transparent'
        }`}
      >
        <Text
          className={`text-xs font-semibold ${
            currentLang === 'en' ? 'text-primary-foreground' : 'text-muted'
          }`}
        >
          {t('common.english')}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => void changeLanguage('hi')}
        accessibilityRole="radio"
        accessibilityLabel={t('common.hindi')}
        accessibilityState={{ selected: currentLang === 'hi' }}
        className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-sm items-center justify-center ${
          currentLang === 'hi' ? 'bg-primary' : 'bg-transparent'
        }`}
      >
        <Text
          className={`text-xs font-semibold ${
            currentLang === 'hi' ? 'text-primary-foreground' : 'text-muted'
          }`}
        >
          {t('common.hindi')}
        </Text>
      </Pressable>
    </View>
  );
}
