import { useTranslation } from 'react-i18next';

/**
 * Full-bleed illustrated cityscape backdrop with animated girl-on-scooter
 * layered naturally inside the landscape (behind foreground bushes and
 * beneath the left-side readability gradient wash).
 */
export function HeroAnimatedLandscape() {
  const { t } = useTranslation();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Layer 1: Base Illustrated Cityscape Panorama */}
      <img
        src="/illustrations/cityscape-hero.png"
        alt={t('landing.heroVisual.mapAria')}
        className="h-full w-full object-cover object-bottom transition-all duration-300 dark:brightness-[0.52] dark:contrast-[1.08]"
      />

      {/* Layer 2: Drifting Clouds & Gliding Birds */}
      <img
        src="/illustrations/clouds.png"
        alt=""
        aria-hidden="true"
        className="animate-drift-slow absolute top-6 left-[34%] w-36 sm:w-48 opacity-85 dark:opacity-45"
      />
      <img
        src="/illustrations/clouds.png"
        alt=""
        aria-hidden="true"
        className="animate-drift-slow absolute top-14 right-[10%] w-28 sm:w-36 opacity-75 dark:opacity-35"
        style={{ animationDelay: '-4.5s' }}
      />
      <img
        src="/illustrations/birds.png"
        alt=""
        aria-hidden="true"
        className="animate-birds-glide absolute top-10 right-[22%] w-14 sm:w-16 opacity-90 dark:opacity-65"
      />

      {/* Layer 3: Girl on Scooter Driving on Street Lane (behind foreground bushes) */}
      <div
        aria-hidden="true"
        className="animate-scooter-drive absolute bottom-[4.5%] sm:bottom-[5.5%] left-0 drop-shadow-[0_8px_12px_rgba(48,61,58,0.18)]"
      >
        <img
          src="/illustrations/woman-scooter.png"
          alt=""
          aria-hidden="true"
          className="h-20 sm:h-28 md:h-32 w-auto object-contain transition-all duration-300 dark:brightness-[0.56] dark:contrast-[1.08]"
        />
      </div>

      {/* Layer 4: Foreground Foliage Frame (occludes scooter naturally at street edges) */}
      <img
        src="/illustrations/bushes.png"
        alt=""
        aria-hidden="true"
        className="absolute -bottom-1 -left-3 w-44 sm:w-60 md:w-72 h-auto object-contain transition-all duration-300 dark:brightness-[0.52] dark:contrast-[1.08]"
      />
      <img
        src="/illustrations/bushes.png"
        alt=""
        aria-hidden="true"
        className="absolute -bottom-1 -right-3 w-48 sm:w-64 md:w-80 h-auto object-contain -scale-x-100 transition-all duration-300 dark:brightness-[0.52] dark:contrast-[1.08]"
      />

      {/* Layer 5: Top Readability Gradient Wash (dims left cityscape, bushes & passing scooter evenly under hero text) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#F7F2E6]/92 via-[#F7F2E6]/62 to-transparent dark:from-[#141A18]/92 dark:via-[#141A18]/65 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#F7F2E6]/75 to-transparent dark:from-[#141A18]/80"
      />
    </div>
  );
}

/**
 * Hero right-column spacer keeping the full animated panorama unobstructed.
 */
export function BhopalHeroVisual() {
  return <div aria-hidden="true" className="hidden lg:block min-h-[340px]" />;
}
