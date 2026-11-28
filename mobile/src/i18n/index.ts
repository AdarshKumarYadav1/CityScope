import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { en } from './en';
import { hi } from './hi';

export const LANGUAGE_STORAGE_KEY = 'civic_platform_language';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export async function loadStoredLanguage(): Promise<'en' | 'hi'> {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'hi' || saved === 'en') {
      await i18n.changeLanguage(saved);
      return saved;
    }
  } catch {
    // Fallback to default English if AsyncStorage is unavailable
  }
  return 'en';
}

export async function setStoredLanguage(lang: 'en' | 'hi'): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write errors
  }
}

export default i18n;
