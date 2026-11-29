import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import type { LanguageCode } from '../../types/database';

interface OverviewHeaderProps {
  displayName: string;
  activeCityLabel: string;
  lang: LanguageCode;
}

/**
 * Editorial header for Admin Overview with contextual reporting period badge
 * and direct Issue Management shortcut.
 */
export function OverviewHeader({ displayName, activeCityLabel, lang }: OverviewHeaderProps) {
  const { t } = useTranslation();
  const [snapshotDate] = useState(() => new Date());

  const todayFormatted = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(snapshotDate);

  return (
    <header className="cs-overview-enter flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#E2D9C5] dark:border-[#2C3834] pb-5">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] px-2.5 py-0.5 text-[#286D67] dark:text-[#65CFC6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#286D67] dark:bg-[#65CFC6]" aria-hidden="true" />
            {t('dashboard.overviewTitle')}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#EFE7D6]/60 dark:bg-[#242E2B] px-2.5 py-0.5 text-[#52615D] dark:text-[#CBD4CE]">
            <MapPin className="h-3 w-3 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
            {activeCityLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] px-2.5 py-0.5 text-[#6E7D78] dark:text-[#97A6A0]">
            <CalendarDays className="h-3 w-3" aria-hidden="true" />
            {t('dashboard.reportingLive')} · {todayFormatted}
          </span>
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
          {t('dashboard.welcome', { name: displayName })}
        </h2>
        <p className="text-xs sm:text-sm text-[#52615D] dark:text-[#CBD4CE] max-w-2xl">
          {t('dashboard.overviewSubtitle')}
        </p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          to="/admin/issues"
          className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#286D67] px-4 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] shadow-[0_1px_2px_rgba(40,109,103,0.18)] transition-colors"
        >
          <span>{t('nav.issues')}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
