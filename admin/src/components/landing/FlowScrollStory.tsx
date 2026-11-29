import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sparkles } from 'lucide-react';

interface StoryBeat {
  id: string;
  start: number;
  end: number;
  step: string;
  titleKey: string;
  bodyKey: string;
  accentBg: string;
}

const STORY_BEATS: StoryBeat[] = [
  {
    id: 'cityscape',
    start: 0,
    end: 0.16,
    step: '01',
    titleKey: 'landing.flowStory.beats.cityscape.title',
    bodyKey: 'landing.flowStory.beats.cityscape.body',
    accentBg: 'bg-[#65CFC6] text-[#1D3532]',
  },
  {
    id: 'enter',
    start: 0.16,
    end: 0.32,
    step: '02',
    titleKey: 'landing.flowStory.beats.enter.title',
    bodyKey: 'landing.flowStory.beats.enter.body',
    accentBg: 'bg-[#F1D995] text-[#303D3A]',
  },
  {
    id: 'pothole',
    start: 0.32,
    end: 0.46,
    step: '03',
    titleKey: 'landing.flowStory.beats.pothole.title',
    bodyKey: 'landing.flowStory.beats.pothole.body',
    accentBg: 'bg-[#E88D75] text-[#FFFDF8]',
  },
  {
    id: 'photo',
    start: 0.46,
    end: 0.62,
    step: '04',
    titleKey: 'landing.flowStory.beats.photo.title',
    bodyKey: 'landing.flowStory.beats.photo.body',
    accentBg: 'bg-[#7952A6] text-[#FFFDF8]',
  },
  {
    id: 'squiggle',
    start: 0.62,
    end: 0.78,
    step: '05',
    titleKey: 'landing.flowStory.beats.squiggle.title',
    bodyKey: 'landing.flowStory.beats.squiggle.body',
    accentBg: 'bg-[#A9B6E8] text-[#1F294D]',
  },
  {
    id: 'community',
    start: 0.78,
    end: 1.01,
    step: '06',
    titleKey: 'landing.flowStory.beats.community.title',
    bodyKey: 'landing.flowStory.beats.community.body',
    accentBg: 'bg-[#C9DECE] text-[#1D4D3B]',
  },
];

export function FlowScrollStory() {
  const { t } = useTranslation();
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const squigglePathRef = useRef<SVGPathElement | null>(null);
  const pathLengthRef = useRef(420);
  const rafRef = useRef<number | null>(null);

  const [progress, setProgress] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const syncVisualsFromProgress = useCallback((p: number) => {
    setProgress(p);

    const path = squigglePathRef.current;
    const pathLen = pathLengthRef.current;
    if (path) {
      const drawStart = 0.45;
      const drawProgress = Math.max(0, Math.min(1, (p - drawStart) / 0.45));
      path.style.strokeDashoffset = `${pathLen * (1 - drawProgress)}`;
    }
  }, []);

  const syncFromVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const p = Math.max(0, Math.min(1, video.currentTime / video.duration));
    syncVisualsFromProgress(p);
  }, [syncVisualsFromProgress]);

  const startAutoplay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setIsPlaying(false);
      });
    }
  }, []);

  const pausePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause?.();
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || reducedMotion || typeof window.matchMedia !== 'function') return;

    const path = squigglePathRef.current;
    const pathLen = path && typeof path.getTotalLength === 'function' ? path.getTotalLength() : 420;
    pathLengthRef.current = pathLen;
    if (path) {
      path.style.strokeDasharray = `${pathLen}`;
      path.style.strokeDashoffset = `${pathLen}`;
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (entry.isIntersecting) {
            startAutoplay();
          } else {
            pausePlayback();
          }
        },
        { threshold: 0.35 }
      );
      observer.observe(section);
    }

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top 78%',
        end: 'bottom 22%',
        onEnter: startAutoplay,
        onEnterBack: startAutoplay,
        onLeave: pausePlayback,
        onLeaveBack: pausePlayback,
      });
    }, sectionRef);

    return () => {
      observer?.disconnect();
      ctx.revert();
    };
  }, [reducedMotion, startAutoplay, pausePlayback]);

  // Smooth rAF progress + SVG sync while the video is actively playing
  useEffect(() => {
    if (!isPlaying || reducedMotion) return;
    let active = true;
    const tick = () => {
      if (!active) return;
      syncFromVideo();
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, reducedMotion, syncFromVideo]);

  const activeBeat =
    STORY_BEATS.find((b) => progress >= b.start && progress < b.end) ??
    STORY_BEATS[STORY_BEATS.length - 1];

  function handleSelectBeat(beat: StoryBeat) {
    const mid = (beat.start + Math.min(1, beat.end)) / 2;
    syncVisualsFromProgress(mid);
    const video = videoRef.current;
    if (video) {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = mid * video.duration;
      }
      startAutoplay();
    }
  }

  return (
    <section
      ref={sectionRef}
      id="flow-story"
      aria-label={t('landing.flowStory.eyebrow')}
      className="relative min-h-[84vh] flex items-center bg-[#EFE7D6] dark:bg-[#19211E] border-b border-[#E2D9C5] dark:border-[#2C3834] overflow-hidden py-14 lg:py-16"
    >
      {/* Subtle Ambient Background Shapes */}
      <div
        aria-hidden="true"
        className="cs-parallax-blob pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#C9DECE]/70 dark:bg-[#286D67]/20"
      />
      <div
        aria-hidden="true"
        className="cs-parallax-blob pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#F1D995]/55 dark:bg-[#59367B]/20"
      />

      <div className="relative z-10 mx-auto max-w-7xl w-full px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Clean Borderless Header */}
        <div className="cs-reveal-head max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF8]/75 dark:bg-[#242E2B]/75 px-3 py-1 text-xs font-semibold text-[#286D67] dark:text-[#65CFC6]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('landing.flowStory.eyebrow')}</span>
          </span>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
            {t('landing.flowStory.title')}
          </h2>
        </div>

        {/* Borderless Video + Focused Story Beats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="cs-reveal-card lg:col-span-8">
            <div className="relative overflow-hidden rounded-3xl aspect-video bg-[#F7F2E6] dark:bg-[#141A18] shadow-[0_24px_64px_-24px_rgba(48,61,58,0.28)]">
              {reducedMotion ? (
                <img
                  src="/illustrations/cityscape-hero.png"
                  alt={t('landing.heroVisual.mapAria')}
                  className="h-full w-full object-cover"
                />
              ) : (
                <video
                  ref={videoRef}
                  src="/media/cityscope-flow-story.mp4"
                  poster="/illustrations/cityscape-hero.png"
                  muted
                  loop
                  playsInline
                  preload="auto"
                  onLoadedMetadata={() => setVideoReady(true)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onTimeUpdate={syncFromVideo}
                  className="h-full w-full object-cover scale-[1.025] origin-top-left"
                />
              )}

              {/* Subtle Animated SVG Squiggle Path */}
              <svg
                viewBox="0 0 800 450"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <path
                  ref={squigglePathRef}
                  d="M450 355C410 315 510 275 465 235C425 200 535 168 488 125"
                  stroke="#65CFC6"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>

              {/* Soft Radial Corner Veil to lower bottom-right AI watermark visibility */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 h-14 w-32 bg-[#235F53]/55 dark:bg-[#141A18]/65 backdrop-blur-sm [mask-image:radial-gradient(ellipse_at_bottom_right,black_32%,transparent_76%)]"
              />

              {!videoReady && !reducedMotion && (
                <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-[#303D3A]/80 px-2.5 py-1 text-[11px] font-medium text-[#FFFDF8]">
                  {t('common.loading')}
                </div>
              )}
            </div>
          </div>

          {/* Right Story Beats: Active Beat Pops Clearly From Blur While Inactive Beats Stay Blurred */}
          <div className="cs-reveal-card lg:col-span-4 space-y-2.5">
            {STORY_BEATS.map((beat) => {
              const isActive = beat.id === activeBeat.id;
              return (
                <button
                  key={beat.id}
                  type="button"
                  onClick={() => handleSelectBeat(beat)}
                  className={`w-full text-left rounded-2xl border p-3.5 cursor-pointer transition-all duration-700 ease-out will-change-[transform,filter,opacity] motion-reduce:blur-none motion-reduce:transition-none ${
                    isActive
                      ? 'opacity-100 blur-0 scale-100 translate-x-0 bg-[#FFFDF8] dark:bg-[#1B2321] border-[#286D67] dark:border-[#65CFC6] shadow-[0_14px_32px_-12px_rgba(40,109,103,0.28)]'
                      : 'opacity-40 blur-[3px] scale-[0.96] translate-x-1 bg-[#FFFDF8]/45 dark:bg-[#1B2321]/45 border-transparent hover:opacity-75 hover:blur-[1px]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`font-mono-num inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${beat.accentBg}`}
                    >
                      {beat.step}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                        {t(beat.titleKey)}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#52615D] dark:text-[#97A6A0]">
                        {t(beat.bodyKey)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
