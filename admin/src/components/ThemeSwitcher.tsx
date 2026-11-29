import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../context/ThemeContext';

export function ThemeSwitcher({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? t('theme.switchToLight') : t('theme.switchToDark')}
      title={isDark ? t('theme.switchToLight') : t('theme.switchToDark')}
      className={`cs-comic-btn inline-flex items-center gap-1.5 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6]/70 dark:hover:bg-[#2E3A36] cursor-pointer ${
        className || 'h-8'
      }`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-[#F1D995]" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[#59367B]" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{isDark ? t('theme.light') : t('theme.dark')}</span>
    </button>
  );
}
