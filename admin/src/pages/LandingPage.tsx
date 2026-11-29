import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { ChaukasBrandLockup } from '../components/ui/CityScopeLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { BhopalHeroVisual, HeroAnimatedLandscape } from '../components/landing/BhopalHeroVisual';
import { FlowScrollStory } from '../components/landing/FlowScrollStory';

export function LandingPage() {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const howItWorksRef = useRef<HTMLElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState(false);
  const androidApkUrl = import.meta.env.VITE_ANDROID_APK_URL?.trim() || '';
  const iosAppUrl = import.meta.env.VITE_IOS_APP_URL?.trim() || '';
  const [activeWorkflowStep, setActiveWorkflowStep] = useState(0);
  const [howInView, setHowInView] = useState(() => typeof IntersectionObserver === 'undefined');

  const mobileAppUrl = import.meta.env.VITE_MOBILE_APP_URL?.trim() || '';
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim() || '';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Scroll-revealed landing animations with reduced-motion respect
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current || typeof window.matchMedia !== 'function') return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      // Hero opening subtle entrance on initial load
      gsap.from('.cs-hero-in', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // Scroll-revealed section headings & editorial copy
      gsap.utils.toArray<HTMLElement>('.cs-reveal-head').forEach((head) => {
        gsap.from(head, {
          y: 26,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: head,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // Scroll-revealed cards / columns with smooth stagger
      gsap.utils.toArray<HTMLElement>('.cs-reveal-card').forEach((card, idx) => {
        gsap.from(card, {
          y: 24,
          opacity: 0,
          duration: 0.6,
          delay: (idx % 4) * 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: card,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // Vertical glowing dividers sweep in cleanly
      gsap.utils.toArray<HTMLElement>('.cs-reveal-divider').forEach((div) => {
        gsap.from(div, {
          scaleY: 0,
          opacity: 0,
          duration: 0.55,
          transformOrigin: 'top center',
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: div,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // GPU-composited gentle scroll parallax on large background circles
      gsap.utils.toArray<HTMLElement>('.cs-parallax-blob').forEach((blob, idx) => {
        gsap.to(blob, {
          y: idx % 2 === 0 ? -36 : 36,
          ease: 'none',
          scrollTrigger: {
            trigger: blob.parentElement ?? blob,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  // Track visibility of How It Works so the loop runs only when scrolled into view
  useEffect(() => {
    const el = howItWorksRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setHowInView(entry.isIntersecting);
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Automatically loop through How It Works steps + sync squiggle line while visible
  useEffect(() => {
    if (!howInView) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveWorkflowStep((prev) => (prev + 1) % 3);
    }, 2800);

    return () => window.clearInterval(timer);
  }, [howInView]);

  const navLinks = [
    { href: '#hero', label: t('landing.nav.home') },
    { href: '#features', label: t('landing.nav.features') },
    { href: '#how-it-works', label: t('landing.nav.howItWorks') },
    { href: '#about', label: t('landing.nav.about') },
  ];

  const features = [
    {
      tag: t('landing.features.items.report.tag'),
      description: t('landing.features.items.report.description'),
      image: '/illustrations/smartphone.png',
      glowBg: 'bg-[#F1D995]/45 dark:bg-[#F1D995]/15',
      badgeBg: 'bg-[#F1D995] text-[#303D3A]',
    },
    {
      tag: t('landing.features.items.community.tag'),
      description: t('landing.features.items.community.description'),
      image: '/illustrations/community-cityscape.png',
      glowBg: 'bg-[#65CFC6]/35 dark:bg-[#65CFC6]/15',
      badgeBg: 'bg-[#65CFC6] text-[#1D3532]',
    },
    {
      tag: t('landing.features.items.priority.tag'),
      description: t('landing.features.items.priority.description'),
      image: '/illustrations/water-tower.png',
      glowBg: 'bg-[#A9B6E8]/40 dark:bg-[#A9B6E8]/15',
      badgeBg: 'bg-[#7952A6] text-[#FFFDF8]',
    },
    {
      tag: t('landing.features.items.resolution.tag'),
      description: t('landing.features.items.resolution.description'),
      image: '/illustrations/woman-submitted.png',
      glowBg: 'bg-[#C9DECE]/55 dark:bg-[#286D67]/25',
      badgeBg: 'bg-[#286D67] text-[#FFFDF8]',
    },
  ];

  const howItWorksSteps = [
    {
      num: '01',
      title: t('landing.howItWorks.steps.report.title'),
      description: t('landing.howItWorks.steps.report.description'),
      image: '/illustrations/woman-noticing.png',
      bg: 'bg-[#F1D995]/45 dark:bg-[#3A2F16]',
    },
    {
      num: '02',
      title: t('landing.howItWorks.steps.mobilise.title'),
      description: t('landing.howItWorks.steps.mobilise.description'),
      image: '/illustrations/woman-photographing.png',
      bg: 'bg-[#A9B6E8]/35 dark:bg-[#232B47]',
    },
    {
      num: '03',
      title: t('landing.howItWorks.steps.resolve.title'),
      description: t('landing.howItWorks.steps.resolve.description'),
      image: '/illustrations/community-cityscape.png',
      bg: 'bg-[#C9DECE]/60 dark:bg-[#19382E]',
    },
  ];

  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#F7F2E6] dark:bg-[#141A18] text-[#303D3A] dark:text-[#F4EFE3] flex flex-col transition-colors"
    >
      {/* 5. Sticky Pastel Navigation Bar */}
      <header
        className={`sticky top-0 z-40 transition-all duration-200 ${
          scrolled
            ? 'bg-[#FFFDF8]/95 dark:bg-[#1B2321]/95 backdrop-blur-md border-b border-[#E2D9C5] dark:border-[#2C3834] shadow-[0_2px_10px_rgba(48,61,58,0.06)]'
            : 'bg-[#F7F2E6]/85 dark:bg-[#141A18]/85 backdrop-blur-xs border-b border-transparent'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#hero" className="flex items-center gap-2 shrink-0" aria-label={t('common.appName')}>
            <ChaukasBrandLockup className="h-9 sm:h-10 w-auto" />
          </a>

          {/* Centre: Section Links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:text-[#286D67] dark:hover:text-[#65CFC6] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right: Theme + Language + Admin Login + Sign Up */}
          <div className="hidden md:flex items-center gap-2">
            <ThemeSwitcher />
            <LanguageSwitcher />
            <Link
              to="/login"
              className="cs-comic-btn inline-flex h-8 items-center justify-center rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#FFFDF8] dark:bg-[#242E2B] px-3.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36]"
            >
              {t('landing.nav.login')}
            </Link>
            <a
              href="/portal"
              className="cs-comic-btn inline-flex h-8 items-center justify-center rounded-xl bg-[#286D67] px-4 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] shadow-xs"
            >
              {t('landing.nav.signUp')}
            </a>
          </div>

          <div className="flex md:hidden items-center gap-1.5">
            <ThemeSwitcher />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-landing-menu"
              aria-label={t('common.openMenu')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] text-[#303D3A] dark:text-[#F4EFE3]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            id="mobile-landing-menu"
            className="md:hidden border-t border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] px-4 py-4 space-y-3 shadow-lg"
          >
            <nav aria-label="Mobile" className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 border-t border-[#EFE7D6] dark:border-[#2C3834] grid grid-cols-2 gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="cs-comic-btn inline-flex h-9 items-center justify-center rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#FFFDF8] dark:bg-[#242E2B] px-3 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3]"
              >
                {t('landing.nav.login')}
              </Link>
              <a
                href="/portal"
                onClick={() => setMobileMenuOpen(false)}
                className="cs-comic-btn inline-flex h-9 items-center justify-center rounded-xl bg-[#286D67] px-3 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752]"
              >
                {t('landing.nav.signUp')}
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 5. Hero Section with Full-Bleed Animated Cityscape Landscape */}
        <section
          id="hero"
          className="relative overflow-hidden min-h-[78vh] lg:min-h-[620px] flex items-center border-b border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6] dark:bg-[#141A18]"
        >
          <HeroAnimatedLandscape />

          <div className="relative z-10 mx-auto max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <h1 className="cs-hero-in font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3] leading-[1.1]">
                  {t('landing.hero.headline')}
                </h1>

                <p className="cs-hero-in text-base sm:text-lg text-[#303D3A]/90 dark:text-[#E5ECE8] leading-relaxed max-w-xl">
                  {t('landing.hero.supportingText')}
                </p>

                <div className="cs-hero-in flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="/portal/report"
                    className="cs-comic-btn inline-flex items-center gap-2 rounded-xl bg-[#286D67] px-5 py-3 text-sm font-bold text-[#FFFDF8] hover:bg-[#1F5752] shadow-sm"
                  >
                    <span>{t('landing.portals.citizenReportAction')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="/portal/nearby"
                    className="cs-comic-btn inline-flex items-center gap-2 rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#FFFDF8]/95 dark:bg-[#1B2321]/95 px-5 py-3 text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]"
                  >
                    <span>{t('landing.portals.citizenNearbyAction')}</span>
                  </a>
                  <a
                    href="#flow-story"
                    className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl border border-transparent px-3.5 py-2.5 text-sm font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#FFFDF8]/95 dark:hover:bg-[#1B2321]/95 hover:text-[#286D67] dark:hover:text-[#65CFC6]"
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

        {/* 6. Google Flow Scroll-Scrubbed Storytelling */}
        <FlowScrollStory />

        {/* 7. Features Section */}
        <section
          id="features"
          className="py-16 sm:py-20 bg-[#F7F2E6] dark:bg-[#141A18] border-b border-[#E2D9C5] dark:border-[#2C3834]"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="cs-reveal-head max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7952A6] dark:text-[#A9B6E8]">
                {t('landing.features.eyebrow')}
              </span>
              <h2 className="font-display mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
                {t('landing.features.title')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-8 lg:gap-y-0">
              {features.map((feat, idx) => (
                <article
                  key={feat.tag}
                  className="cs-reveal-card group relative px-4 sm:px-6 py-2 flex flex-col justify-between gap-5"
                >
                  {/* Vertical Glowing Theme Divider (desktop + 2-col alternating) */}
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className={`cs-reveal-divider pointer-events-none absolute inset-y-3 left-0 ${
                        idx % 2 === 1 ? 'hidden sm:block' : 'hidden lg:block'
                      }`}
                    >
                      <span className="absolute inset-y-0 left-0 w-[3px] -translate-x-px bg-gradient-to-b from-transparent via-[#65CFC6]/75 dark:via-[#65CFC6]/60 to-transparent blur-[3px]" />
                      <span className="absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-[#286D67]/70 dark:via-[#65CFC6]/85 to-transparent" />
                    </div>
                  )}

                  {/* Mobile Horizontal Glowing Divider */}
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className="sm:hidden relative h-px mb-2 bg-gradient-to-r from-transparent via-[#286D67]/50 dark:via-[#65CFC6]/60 to-transparent"
                    >
                      <span className="absolute inset-0 bg-gradient-to-r from-transparent via-[#65CFC6]/60 to-transparent blur-[2px]" />
                    </div>
                  )}

                  <div className="relative h-40 flex items-center justify-center">
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute h-28 w-28 rounded-full blur-2xl ${feat.glowBg} transition-transform duration-300 group-hover:scale-110`}
                    />
                    <img
                      src={feat.image}
                      alt={feat.tag}
                      className="relative z-10 h-36 w-auto object-contain group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="space-y-2.5 text-center sm:text-left">
                    <span
                      className={`inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-bold tracking-wider ${feat.badgeBg}`}
                    >
                      {feat.tag}
                    </span>
                    <p className="text-sm leading-relaxed text-[#52615D] dark:text-[#CBD4CE]">
                      {feat.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 7. How It Works Timeline */}
        <section
          ref={howItWorksRef}
          id="how-it-works"
          className="relative overflow-hidden py-16 sm:py-20 bg-[#FFFDF8] dark:bg-[#1B2321] border-b border-[#E2D9C5] dark:border-[#2C3834]"
        >
          {/* Large Colorful Aesthetic Background Circles */}
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -top-24 -left-20 h-80 w-80 rounded-full bg-[#F1D995]/45 dark:bg-[#6E5824]/25"
          />
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -top-16 right-[10%] h-64 w-64 rounded-full bg-[#A9B6E8]/35 dark:bg-[#495587]/20"
          />
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -bottom-28 left-[28%] h-72 w-72 rounded-full bg-[#E9BDB4]/40 dark:bg-[#6B423D]/20"
          />
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -bottom-24 -right-20 h-88 w-88 rounded-full bg-[#C9DECE]/65 dark:bg-[#286D67]/25"
          />

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="cs-reveal-head max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#286D67] dark:text-[#65CFC6]">
                {t('landing.howItWorks.eyebrow')}
              </span>
              <h2 className="font-display mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
                {t('landing.howItWorks.title')}
              </h2>
            </div>

            <div className="cs-reveal-card relative">
              {/* Auto-animated squiggly SVG path synchronized with the looping workflow steps */}
              <svg
                viewBox="0 0 1000 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="hidden lg:block w-full h-12 mb-3 overflow-visible"
              >
                {/* Faint dashed track */}
                <path
                  d="M150 32C260 6 340 58 500 32C660 6 740 58 850 32"
                  stroke="#65CFC6"
                  strokeOpacity="0.28"
                  strokeWidth="4"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                />
                {/* Synchronized traveling squiggly line */}
                <path
                  d="M150 32C260 6 340 58 500 32C660 6 740 58 850 32"
                  pathLength={100}
                  stroke="#286D67"
                  className="dark:stroke-[#65CFC6] transition-[stroke-dashoffset] duration-700 ease-in-out"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray="100"
                  strokeDashoffset={
                    activeWorkflowStep === 0 ? 85 : activeWorkflowStep === 1 ? 50 : 0
                  }
                />
                {/* Step anchor dots along curve */}
                <circle
                  cx="150"
                  cy="32"
                  r={activeWorkflowStep === 0 ? 7.5 : 5}
                  fill={activeWorkflowStep >= 0 ? '#E88D75' : '#C9DECE'}
                  className="transition-all duration-500"
                />
                <circle
                  cx="500"
                  cy="32"
                  r={activeWorkflowStep === 1 ? 7.5 : 5}
                  fill={activeWorkflowStep >= 1 ? '#E88D75' : '#C9DECE'}
                  className="transition-all duration-500"
                />
                <circle
                  cx="850"
                  cy="32"
                  r={activeWorkflowStep === 2 ? 7.5 : 5}
                  fill={activeWorkflowStep >= 2 ? '#E88D75' : '#C9DECE'}
                  className="transition-all duration-500"
                />
              </svg>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {howItWorksSteps.map((step, idx) => {
                  const isActive = idx === activeWorkflowStep;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => setActiveWorkflowStep(idx)}
                      className={`block w-full text-left rounded-3xl border bg-[#F7F2E6] dark:bg-[#141A18] p-6 space-y-4 cursor-pointer transition-all duration-700 ease-out motion-reduce:blur-none motion-reduce:scale-100 motion-reduce:translate-y-0 ${
                        isActive
                          ? 'opacity-100 blur-0 scale-[1.03] -translate-y-1.5 border-[#286D67] dark:border-[#65CFC6] shadow-[0_22px_50px_-14px_rgba(40,109,103,0.28)]'
                          : 'opacity-50 blur-[2px] scale-[0.97] translate-y-0 border-[#E2D9C5] dark:border-[#2C3834] hover:opacity-85 hover:blur-[0.5px]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono-num rounded-xl px-3 py-1 text-xs font-bold transition-colors ${
                            isActive
                              ? 'bg-[#286D67] text-[#FFFDF8]'
                              : 'bg-[#286D67]/75 text-[#FFFDF8]'
                          }`}
                        >
                          {t('landing.howItWorks.stepLabel', { num: step.num })}
                        </span>
                        <span
                          className={`h-2.5 w-2.5 rounded-full transition-transform duration-300 ${
                            isActive ? 'bg-[#E88D75] scale-125' : 'bg-[#E88D75]/50'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <div
                        className={`h-40 rounded-2xl ${step.bg} flex items-center justify-center p-3 overflow-hidden`}
                      >
                        <img
                          src={step.image}
                          alt={step.title}
                          className={`h-full w-auto object-contain transition-transform duration-500 ${
                            isActive ? 'scale-105' : 'scale-100'
                          }`}
                        />
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {step.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#52615D] dark:text-[#CBD4CE]">
                        {step.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* About / Trust Connection Section */}
        <section
          id="about"
          className="relative overflow-hidden py-16 sm:py-20 bg-[#C9DECE]/45 dark:bg-[#19211E] border-b border-[#E2D9C5] dark:border-[#2C3834]"
        >
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#65CFC6]/35 dark:bg-[#286D67]/20"
          />
          <div
            aria-hidden="true"
            className="cs-parallax-blob pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#F1D995]/40 dark:bg-[#6E5824]/20"
          />
          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="cs-reveal-head lg:col-span-6 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#286D67] dark:text-[#65CFC6]">
                {t('landing.about.eyebrow')}
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3] leading-tight">
                {t('landing.about.title')}
              </h2>
              <p className="text-base text-[#52615D] dark:text-[#CBD4CE] leading-relaxed">
                {t('landing.about.description')}
              </p>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="cs-reveal-card rounded-3xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1D995] text-[#303D3A]">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                  {t('landing.about.citizenCardTitle')}
                </h3>
                <p className="text-xs leading-relaxed text-[#52615D] dark:text-[#CBD4CE]">
                  {t('landing.about.citizenCardDesc')}
                </p>
              </div>

              <div className="cs-reveal-card rounded-3xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7952A6] text-[#FFFDF8]">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                  {t('landing.about.adminCardTitle')}
                </h3>
                <p className="text-xs leading-relaxed text-[#52615D] dark:text-[#CBD4CE]">
                  {t('landing.about.adminCardDesc')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Three-Portal Gateway & ChaukasCitizen CTA Section */}
        <section
          id="join-cityscope"
          className="relative overflow-hidden py-16 sm:py-20 bg-[#286D67] dark:bg-[#163B38] text-[#FFFDF8]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 text-center space-y-8">
            <div className="cs-reveal-head space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F1D995]">
                {t('landing.portals.eyebrow')}
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#FFFDF8]">
                {t('landing.join.headline')}
              </h2>
              <p className="text-base sm:text-lg text-[#C9DECE] max-w-2xl mx-auto">
                {t('landing.join.supportingText')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-left">
              {/* Citizen Web & Mobile Portal Card */}
              <div className="cs-reveal-card rounded-3xl border border-[#65CFC6]/40 bg-[#1F5752]/85 dark:bg-[#102B29]/90 p-6 flex flex-col justify-between space-y-5 shadow-sm">
                <div className="space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1D995] text-[#303D3A]">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#FFFDF8]">
                    {t('landing.portals.citizenTitle')}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#E2EFE7]">
                    {t('landing.portals.citizenDesc')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/portal"
                    className="cs-comic-btn cs-comic-btn-on-dark inline-flex items-center gap-1.5 rounded-xl bg-[#F1D995] px-4 py-2 text-xs font-bold text-[#303D3A] hover:bg-[#e8cb78]"
                  >
                    <span>{t('landing.portals.citizenAction')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  {mobileAppUrl ? (
                    <a
                      href={mobileAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="cs-comic-btn cs-comic-btn-on-dark inline-flex items-center gap-1.5 rounded-xl border border-[#FFFDF8]/40 px-3 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#FFFDF8]/10"
                    >
                      <span>{t('landing.join.cta')}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-[#65CFC6]/35 bg-[#286D67]/60 px-3 py-2 text-[11px] font-semibold text-[#E2EFE7]">
                      {t('landing.join.cta')} — {t('landing.join.mobileBadge')}
                    </span>
                  )}
                </div>
              </div>

              {/* Municipal Authority Portal Card */}
              <div className="cs-reveal-card rounded-3xl border border-[#65CFC6]/30 bg-[#1F5752]/70 dark:bg-[#102B29]/80 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#65CFC6]/20 text-[#65CFC6] border border-[#65CFC6]/40">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#FFFDF8]">
                    {t('landing.portals.authorityTitle')}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#DCEFE4]">
                    {t('landing.portals.authorityDesc')}
                  </p>
                </div>
                <div>
                  <Link
                    to="/authority/login"
                    className="cs-comic-btn cs-comic-btn-on-dark inline-flex items-center gap-1.5 rounded-xl border border-[#FFFDF8]/40 bg-transparent px-4 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#FFFDF8]/10"
                  >
                    <span>{t('landing.portals.authorityAction')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Platform Admin Portal Card */}
              <div className="cs-reveal-card rounded-3xl border border-[#65CFC6]/30 bg-[#1F5752]/70 dark:bg-[#102B29]/80 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7952A6]/40 text-[#EDE4F6] border border-[#A9B6E8]/40">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#FFFDF8]">
                    {t('landing.portals.adminTitle')}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#DCEFE4]">
                    {t('landing.portals.adminDesc')}
                  </p>
                </div>
                <div>
                  <Link
                    to="/login"
                    className="cs-comic-btn cs-comic-btn-on-dark inline-flex items-center gap-1.5 rounded-xl border border-[#FFFDF8]/40 bg-transparent px-4 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#FFFDF8]/10"
                  >
                    <span>{t('landing.portals.adminAction')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Download Mobile App (APK / iOS) */}
            <div className="mx-auto max-w-4xl rounded-3xl border border-[#65CFC6]/35 bg-[#1B4B47]/80 dark:bg-[#102B29]/90 p-6 sm:p-8 text-center space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFDF8]">
                  {t('landing.footer.downloadTitle')}
                </h3>
                <p className="text-xs sm:text-sm text-[#DCEFE4] max-w-xl mx-auto">
                  {t('landing.footer.downloadSubtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {androidApkUrl ? (
                  <a
                    href={androidApkUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FFFDF8] px-4 py-2.5 text-xs font-bold text-[#1F5752] hover:bg-[#F1ECE0] transition shadow-xs"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{t('landing.footer.downloadAndroid')}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDownloadNotice(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FFFDF8] px-4 py-2.5 text-xs font-bold text-[#1F5752] hover:bg-[#F1ECE0] transition shadow-xs cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{t('landing.footer.downloadAndroid')}</span>
                  </button>
                )}

                {iosAppUrl ? (
                  <a
                    href={iosAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#FFFDF8]/45 bg-transparent px-4 py-2.5 text-xs font-bold text-[#FFFDF8] hover:bg-[#FFFDF8]/10 transition"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{t('landing.footer.downloadIos')}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDownloadNotice(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#FFFDF8]/45 bg-transparent px-4 py-2.5 text-xs font-bold text-[#FFFDF8] hover:bg-[#FFFDF8]/10 transition cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{t('landing.footer.downloadIos')}</span>
                  </button>
                )}

                <a
                  href="/portal"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#65CFC6]/50 bg-[#286D67]/60 px-4 py-2.5 text-xs font-bold text-[#FFFDF8] hover:bg-[#286D67] transition"
                >
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  <span>{t('landing.footer.openWebApp')}</span>
                </a>
              </div>
              {downloadNotice && (
                <p className="text-xs text-[#F1D995]">
                  {t('landing.footer.downloadUnavailable')}
                </p>
              )}
            </div>

            <div className="mx-auto max-w-2xl flex items-center justify-center gap-1.5 text-[11px] text-[#C9DECE]">
              <Lock className="h-3.5 w-3.5 text-[#F1D995] shrink-0" aria-hidden="true" />
              <span>{t('landing.join.adminProvisionNote')}</span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#FFFDF8] dark:bg-[#1B2321] border-t border-[#E2D9C5] dark:border-[#2C3834] py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-sm">
            <div className="flex items-center">
              <ChaukasBrandLockup className="h-8 w-auto" />
            </div>
            <p className="text-xs leading-relaxed text-[#6E7D78] dark:text-[#97A6A0]">
              {t('landing.footer.description')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE]">
            <a href="#features" className="hover:text-[#286D67] dark:hover:text-[#65CFC6] transition">
              {t('landing.nav.features')}
            </a>
            <a href="#how-it-works" className="hover:text-[#286D67] dark:hover:text-[#65CFC6] transition">
              {t('landing.nav.howItWorks')}
            </a>
            <a href="#about" className="hover:text-[#286D67] dark:hover:text-[#65CFC6] transition">
              {t('landing.nav.about')}
            </a>
            <a
              href="/portal"
              className="text-[#286D67] dark:text-[#65CFC6] font-bold hover:underline"
            >
              {t('landing.nav.citizenPortal')}
            </a>
            <Link
              to="/authority/login"
              className="hover:text-[#286D67] dark:hover:text-[#65CFC6] transition"
            >
              {t('landing.nav.authorityLogin')}
            </Link>
            <Link to="/login" className="text-[#286D67] dark:text-[#65CFC6] hover:underline">
              {t('landing.nav.adminLogin')}
            </Link>
            <a
              href={`mailto:${contactEmail || 'support@cityscope.civic'}`}
              className="hover:text-[#286D67] dark:hover:text-[#65CFC6] transition"
            >
              {contactEmail || 'support@cityscope.civic'}
            </a>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-[#EFE7D6] dark:border-[#2C3834] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
          <span>{t('landing.footer.copyright')}</span>
          <span>{t('common.platformSubtitle')}</span>
        </div>
      </footer>
    </div>
  );
}
