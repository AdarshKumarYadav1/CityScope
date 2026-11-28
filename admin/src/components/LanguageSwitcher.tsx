import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { changeLanguage } = useAuth();
  const currentLang = i18n.language === 'hi' ? 'hi' : 'en';

  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
      <button
        type="button"
        onClick={() => void changeLanguage('en')}
        className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
          currentLang === 'en'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        {t('common.english')}
      </button>
      <button
        type="button"
        onClick={() => void changeLanguage('hi')}
        className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
          currentLang === 'hi'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        {t('common.hindi')}
      </button>
    </div>
  );
}
