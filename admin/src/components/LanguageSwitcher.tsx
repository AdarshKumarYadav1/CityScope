import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const { changeLanguage } = useAuth();
  const currentLang = i18n.language === 'hi' ? 'hi' : 'en';

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#EFE7D6]/70 dark:bg-[#242E2B] p-1 ${className}`}
    >
      <button
        type="button"
        onClick={() => void changeLanguage('en')}
        className={`cs-comic-btn-sm px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
          currentLang === 'en'
            ? 'bg-[#FFFDF8] dark:bg-[#1B2321] text-[#303D3A] dark:text-[#F4EFE3] shadow-xs'
            : 'text-[#6E7D78] dark:text-[#97A6A0] hover:text-[#303D3A] dark:hover:text-[#F4EFE3]'
        }`}
      >
        {t('common.english')}
      </button>
      <button
        type="button"
        onClick={() => void changeLanguage('hi')}
        className={`cs-comic-btn-sm px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
          currentLang === 'hi'
            ? 'bg-[#FFFDF8] dark:bg-[#1B2321] text-[#303D3A] dark:text-[#F4EFE3] shadow-xs'
            : 'text-[#6E7D78] dark:text-[#97A6A0] hover:text-[#303D3A] dark:hover:text-[#F4EFE3]'
        }`}
      >
        {t('common.hindi')}
      </button>
    </div>
  );
}
