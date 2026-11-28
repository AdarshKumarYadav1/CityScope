import { useTranslation } from 'react-i18next';
import { CheckCircle2, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function BhopalHeroVisual() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className="relative rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.55)]">
      {/* Top Preview Frame Header */}
      <div className="flex items-center justify-between gap-2 px-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <MapPin className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" aria-hidden="true" />
            <span>{t('landing.heroVisual.mapTitle')}</span>
          </span>
        </div>
        <span className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {t('landing.illustrativePreview')}
        </span>
      </div>

      {/* Stylised Bhopal Urban Map SVG Canvas */}
      <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F1F5F9] dark:bg-slate-950 aspect-[4/3] sm:aspect-[16/12]">
        <svg
          viewBox="0 0 600 450"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full"
          role="img"
          aria-label={t('landing.heroVisual.mapAria')}
        >
          {/* Subtle base grid */}
          <rect width="600" height="450" fill={isDark ? '#0B1220' : '#F4F7FA'} />
          <g stroke={isDark ? '#1E293B' : '#E2E8F0'} strokeWidth="1">
            <path d="M0 90H600M0 180H600M0 270H600M0 360H600" />
            <path d="M100 0V450M200 0V450M300 0V450M400 0V450M500 0V450" />
          </g>

          {/* Stylised Bhopal Upper Lake (Bhojtal) */}
          <path
            d="M0 140C45 135 88 152 128 178C164 202 182 238 148 265C112 292 48 282 0 296V140Z"
            fill={isDark ? '#0F293A' : '#DCEFF3'}
            stroke={isDark ? '#164E63' : '#BAE0E8'}
            strokeWidth="1.5"
          />
          <text
            x="26"
            y="222"
            fill={isDark ? '#67E8F9' : '#4B7C88'}
            fontSize="11"
            fontWeight="600"
            letterSpacing="0.06em"
          >
            BHOJTAL
          </text>

          {/* Arterial Roads */}
          <path
            d="M150 45C225 98 290 155 372 225C435 278 510 330 595 365"
            stroke={isDark ? '#1E293B' : '#CBD5E1'}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M150 45C225 98 290 155 372 225C435 278 510 330 595 365"
            stroke={isDark ? '#334155' : '#FFFFFF'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M190 425C240 340 295 275 370 225C440 178 505 130 580 72"
            stroke={isDark ? '#1E293B' : '#CBD5E1'}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M190 425C240 340 295 275 370 225C440 178 505 130 580 72"
            stroke={isDark ? '#334155' : '#FFFFFF'}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M210 110H540M170 315H510"
            stroke={isDark ? '#1E293B' : '#E2E8F0'}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Bhopal Locality Labels */}
          <text x="225" y="95" fill={isDark ? '#94A3B8' : '#64748B'} fontSize="10" fontWeight="600">
            TT NAGAR
          </text>
          <text x="385" y="210" fill={isDark ? '#94A3B8' : '#64748B'} fontSize="10" fontWeight="600">
            MP NAGAR
          </text>
          <text x="330" y="340" fill={isDark ? '#94A3B8' : '#64748B'} fontSize="10" fontWeight="600">
            ARERA COLONY
          </text>

          {/* Secondary civic markers */}
          <circle cx="245" cy="128" r="6" fill="#0284C7" stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="2" />
          <circle cx="465" cy="155" r="6" fill="#059669" stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="2" />
          <circle cx="315" cy="312" r="6" fill="#D97706" stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="2" />
          <circle cx="485" cy="295" r="5" fill="#64748B" stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="2" />
        </svg>

        {/* Animated Focus Marker (MP Nagar) */}
        <div className="absolute left-[61%] top-[47%] -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <span className="animate-pulse-ring absolute -inset-3 rounded-full bg-teal-500/40" />
          <span className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 bg-[#0F766E] shadow-md">
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
          </span>
        </div>

        {/* Floating Issue Summary Card */}
        <div className="animate-float-subtle absolute left-3 top-3 sm:left-4 sm:top-4 max-w-[235px] rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs p-3 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
              {t('landing.heroVisual.sampleBadge')}
            </span>
            <span className="text-[10px] font-medium text-slate-400">MP Nagar</span>
          </div>
          <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            {t('landing.heroVisual.sampleIssueTitle')}
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-medium text-slate-700 dark:text-slate-200">
              <Users className="h-3 w-3 text-[#0F766E] dark:text-teal-400" aria-hidden="true" />
              {t('landing.heroVisual.supportIndicator')}
            </span>
          </div>
        </div>

        {/* Bottom Floating Resolution Status Card */}
        <div className="absolute right-3 bottom-3 sm:right-4 sm:bottom-4 max-w-[250px] rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs p-3 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" aria-hidden="true" />
              {t('landing.heroVisual.statusIndicatorTitle')}
            </span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((step) => (
              <span
                key={step}
                className={`h-1.5 rounded-full ${
                  step <= 4 ? 'bg-[#0F766E] dark:bg-teal-500' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
          <div className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
            {t('landing.heroVisual.statusTrack')}
          </div>
        </div>
      </div>
    </div>
  );
}
