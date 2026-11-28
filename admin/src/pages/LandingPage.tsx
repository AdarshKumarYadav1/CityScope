import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  Layers,
  Lock,
  MapPin,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { CityScopeLogo } from '../components/ui/CityScopeLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { BhopalHeroVisual } from '../components/landing/BhopalHeroVisual';

type ImpactPillarId = 'mapping' | 'participation' | 'priority' | 'resolution';

export function LandingPage() {
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeImpact, setActiveImpact] = useState<ImpactPillarId>('mapping');

  const mobileAppUrl = import.meta.env.VITE_MOBILE_APP_URL?.trim() || '';
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim() || '';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { href: '#hero', label: t('landing.nav.home') },
    { href: '#features', label: t('landing.nav.features') },
    { href: '#how-it-works', label: t('landing.nav.howItWorks') },
    { href: '#about', label: t('landing.nav.about') },
  ];

  const features = [
    {
      icon: Camera,
      title: t('landing.features.items.report.title'),
      description: t('landing.features.items.report.description'),
    },
    {
      icon: Users,
      title: t('landing.features.items.community.title'),
      description: t('landing.features.items.community.description'),
    },
    {
      icon: SlidersHorizontal,
      title: t('landing.features.items.priority.title'),
      description: t('landing.features.items.priority.description'),
    },
    {
      icon: CheckCircle2,
      title: t('landing.features.items.resolution.title'),
      description: t('landing.features.items.resolution.description'),
    },
  ];

  const steps = [
    {
      num: '01',
      tag: t('landing.howItWorks.steps.report.tag'),
      description: t('landing.howItWorks.steps.report.description'),
      icon: MapPin,
    },
    {
      num: '02',
      tag: t('landing.howItWorks.steps.mobilise.tag'),
      description: t('landing.howItWorks.steps.mobilise.description'),
      icon: Users,
    },
    {
      num: '03',
      tag: t('landing.howItWorks.steps.resolve.tag'),
      description: t('landing.howItWorks.steps.resolve.description'),
      icon: ShieldCheck,
    },
  ];

  const impactPillars: Array<{
    id: ImpactPillarId;
    title: string;
    subtitle: string;
    detail: string;
    highlights: string[];
  }> = [
    {
      id: 'mapping',
      title: t('landing.impact.pillars.mapping.title'),
      subtitle: t('landing.impact.pillars.mapping.subtitle'),
      detail: t('landing.impact.pillars.mapping.detail'),
      highlights: [
        t('landing.impact.pillars.mapping.h1'),
        t('landing.impact.pillars.mapping.h2'),
        t('landing.impact.pillars.mapping.h3'),
      ],
    },
    {
      id: 'participation',
      title: t('landing.impact.pillars.participation.title'),
      subtitle: t('landing.impact.pillars.participation.subtitle'),
      detail: t('landing.impact.pillars.participation.detail'),
      highlights: [
        t('landing.impact.pillars.participation.h1'),
        t('landing.impact.pillars.participation.h2'),
        t('landing.impact.pillars.participation.h3'),
      ],
    },
    {
      id: 'priority',
      title: t('landing.impact.pillars.priority.title'),
      subtitle: t('landing.impact.pillars.priority.subtitle'),
      detail: t('landing.impact.pillars.priority.detail'),
      highlights: [
        t('landing.impact.pillars.priority.h1'),
        t('landing.impact.pillars.priority.h2'),
        t('landing.impact.pillars.priority.h3'),
      ],
    },
    {
      id: 'resolution',
      title: t('landing.impact.pillars.resolution.title'),
      subtitle: t('landing.impact.pillars.resolution.subtitle'),
      detail: t('landing.impact.pillars.resolution.detail'),
      highlights: [
        t('landing.impact.pillars.resolution.h1'),
        t('landing.impact.pillars.resolution.h2'),
        t('landing.impact.pillars.resolution.h3'),
      ],
    },
  ];

  const selectedImpact =
    impactPillars.find((p) => p.id === activeImpact) ?? impactPillars[0];

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* 2. Sticky Navigation Bar */}
      <header
        className={`sticky top-0 z-40 transition-all duration-200 ${
          scrolled
            ? 'bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
            : 'bg-[#F7F8FA]/80 dark:bg-slate-950/80 backdrop-blur-xs border-b border-transparent'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Mark & Wordmark */}
          <a href="#hero" className="flex items-center gap-2.5 shrink-0">
            <CityScopeLogo className="h-8 w-8" />
            <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {t('common.appName')}
            </span>
          </a>

          {/* Centre: Section Links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right: Theme + Language + Login + Sign Up */}
          <div className="hidden md:flex items-center gap-2">
            <ThemeSwitcher />
            <LanguageSwitcher />
            <Link
              to="/login"
              className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              {t('landing.nav.login')}
            </Link>
            <a
              href="#join-cityscope"
              className="inline-flex h-8 items-center justify-center rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D625B] shadow-xs transition"
            >
              {t('landing.nav.signUp')}
            </a>
          </div>

          {/* Mobile Hamburger */}
          <div className="flex md:hidden items-center gap-1.5">
            <ThemeSwitcher />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-landing-menu"
              aria-label={t('common.openMenu')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Accessible Dropdown Menu */}
        {mobileMenuOpen && (
          <div
            id="mobile-landing-menu"
            className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-3 shadow-lg"
          >
            <nav aria-label="Mobile" className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {t('landing.nav.login')}
              </Link>
              <a
                href="#join-cityscope"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 inline-flex h-9 items-center justify-center rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white"
              >
                {t('landing.nav.signUp')}
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 3. Hero Section */}
        <section
          id="hero"
          className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-b from-white via-[#F7F8FA] to-[#F7F8FA] dark:from-slate-900 dark:via-slate-950 dark:to-slate-950"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 dark:border-teal-800 bg-[#F0FDFA] dark:bg-teal-950/60 px-3 py-1 text-xs font-medium text-[#0F766E] dark:text-teal-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('landing.hero.eyebrow')}</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12]">
                  {t('landing.hero.headline')}
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  {t('landing.hero.supportingText')}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#join-cityscope"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0D625B] shadow-sm transition"
                  >
                    <span>{t('landing.hero.primaryCta')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    <span>{t('landing.hero.secondaryCta')}</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <BhopalHeroVisual />
              </div>
            </div>
          </div>
        </section>

        {/* 4. Trust / Introduction Section */}
        <section
          id="about"
          className="py-16 sm:py-20 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                  {t('landing.about.eyebrow')}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {t('landing.about.title')}
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('landing.about.description')}
                </p>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-slate-950 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('landing.about.architectureLabel')}
                    </span>
                    <span className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {t('landing.illustrativePreview')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <Smartphone className="h-4 w-4 text-[#0F766E] dark:text-teal-400" aria-hidden="true" />
                        <span>{t('landing.about.citizenCardTitle')}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {t('landing.about.citizenCardDesc')}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <Layers className="h-4 w-4 text-slate-800 dark:text-slate-200" aria-hidden="true" />
                        <span>{t('landing.about.adminCardTitle')}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {t('landing.about.adminCardDesc')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Features Section */}
        <section
          id="features"
          className="py-16 sm:py-20 bg-[#F7F8FA] dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                {t('landing.features.eyebrow')}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t('landing.features.title')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-teal-300 dark:hover:border-teal-700 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-100 dark:border-teal-900 bg-[#F0FDFA] dark:bg-teal-950/70 text-[#0F766E] dark:text-teal-400 group-hover:bg-[#0F766E] group-hover:text-white transition-colors">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. How It Works Section */}
        <section
          id="how-it-works"
          className="py-16 sm:py-20 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                {t('landing.howItWorks.eyebrow')}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t('landing.howItWorks.title')}
              </h2>
            </div>

            <div className="relative">
              {/* Connecting Track Line (desktop) */}
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-7 left-[12%] right-[12%] h-0.5 bg-gradient-to-r from-teal-200 via-[#0F766E] to-emerald-500 dark:from-teal-900 dark:via-teal-500 dark:to-emerald-500"
              />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {steps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.num}
                      className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-slate-950 p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 text-[#0F766E] dark:text-teal-400 shadow-xs">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <span className="font-mono-num text-xs font-bold tracking-widest text-[#0F766E] dark:text-teal-400">
                          {t('landing.howItWorks.stepLabel', { num: step.num })}
                        </span>
                      </div>
                      <h3 className="text-base font-bold tracking-wide text-slate-900 dark:text-slate-100">
                        {step.tag}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                        {step.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 7. City Impact Section */}
        <section
          id="impact"
          className="py-16 sm:py-20 bg-[#F7F8FA] dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div className="max-w-2xl">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                  {t('landing.impact.eyebrow')}
                </span>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {t('landing.impact.title')}
                </h2>
              </div>
              <span className="self-start sm:self-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('landing.illustrativePreview')}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Pillar Tabs */}
              <div className="lg:col-span-5 space-y-2.5" role="tablist" aria-label={t('landing.impact.title')}>
                {impactPillars.map((pillar) => {
                  const isActive = pillar.id === activeImpact;
                  return (
                    <button
                      key={pillar.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveImpact(pillar.id)}
                      className={`w-full text-left rounded-xl border p-4 transition cursor-pointer ${
                        isActive
                          ? 'border-[#0F766E] dark:border-teal-500 bg-white dark:bg-slate-900 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-900'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {pillar.title}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {pillar.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pillar Preview Panel */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs space-y-5">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                    {selectedImpact.subtitle}
                  </div>
                  <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
                    {selectedImpact.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedImpact.detail}
                  </p>
                </div>

                <ul className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {selectedImpact.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-teal-400 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-slate-950 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <span>{t('landing.impact.noFakeStatsNote')}</span>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                  >
                    <span>{t('landing.nav.adminLogin')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. Join CityScope CTA Section */}
        <section id="join-cityscope" className="py-16 sm:py-20 bg-slate-900 text-white">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {t('landing.join.headline')}
            </h2>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto">
              {t('landing.join.supportingText')}
            </p>

            {/* Mobile app signup guidance + Admin separation */}
            <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-800/60 p-6 text-left space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white">
                    {t('landing.join.citizenAppTitle')}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {t('landing.join.citizenAppBody')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-700/80">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Lock className="h-3.5 w-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                  <span>{t('landing.join.adminProvisionNote')}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {mobileAppUrl ? (
                    <a
                      href={mobileAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D625B] transition"
                    >
                      <span>{t('landing.join.cta')}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white">
                      {t('landing.join.cta')} — {t('landing.join.mobileBadge')}
                    </span>
                  )}

                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                  >
                    <span>{t('landing.nav.adminLogin')}</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-sm">
            <div className="flex items-center gap-2">
              <CityScopeLogo className="h-7 w-7" />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('common.appName')}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t('landing.footer.description')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-slate-100 transition">
              {t('landing.nav.features')}
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-slate-100 transition">
              {t('landing.nav.howItWorks')}
            </a>
            <a href="#about" className="hover:text-slate-900 dark:hover:text-slate-100 transition">
              {t('landing.nav.about')}
            </a>
            <Link
              to="/login"
              className="text-[#0F766E] dark:text-teal-400 font-semibold hover:underline"
            >
              {t('landing.nav.adminLogin')}
            </Link>
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="hover:text-slate-900 dark:hover:text-slate-100 transition"
              >
                {contactEmail}
              </a>
            )}
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
          <span>{t('landing.footer.copyright')}</span>
          <span>{t('common.platformSubtitle')}</span>
        </div>
      </footer>
    </div>
  );
}
