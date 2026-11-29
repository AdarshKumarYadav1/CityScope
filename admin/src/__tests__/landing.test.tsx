import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignOut = vi.fn();
const mockProfileSelectSingle = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signInWithPassword: vi.fn(),
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: () => mockProfileSelectSingle(),
            }),
          }),
        };
      }
      return {
        select: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
          eq: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      };
    },
  },
}));

describe('CityScope Public Landing Page & Routing Guard', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
    window.history.pushState({}, '', '/');
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSignOut.mockResolvedValue({ error: null });
  });

  it('renders public landing page at / with Flow story, features, and how-it-works without authentication', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Your City. Your Voice. Real Change.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'From One Citizen Photo to Community Action.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Everything Your City Needs to Move Forward.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Better Cities Begin With Better Connections.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Better Neighbourhoods Start With You.' })
    ).toBeInTheDocument();

    // Brand logo lockup, animated girl-on-scooter asset, and Flow video are wired cleanly
    expect(screen.getAllByAltText('ChaukasCitizen').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Join ChaukasCitizen/)).toBeInTheDocument();
    expect(document.querySelector('img[src="/illustrations/woman-scooter.png"]')).toBeInTheDocument();
    expect(document.querySelector('img[src="/illustrations/woman-submitted.png"]')).toBeInTheDocument();
    expect(screen.queryByText('Illustrative Preview')).not.toBeInTheDocument();
    expect(screen.queryByText('Sample Cluster')).not.toBeInTheDocument();
    expect(screen.queryByText('Civic Infrastructure Intelligence')).not.toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Report an Issue' }).className).toContain('cs-comic-btn');
    expect(screen.getByRole('link', { name: 'Explore Nearby Issues' }).className).toContain('cs-comic-btn');

    const flowVideo = document.querySelector('video');
    expect(flowVideo?.getAttribute('src')).toBe('/media/cityscope-flow-story.mp4');

    // Section anchors match navbar links
    expect(document.getElementById('hero')).toBeInTheDocument();
    expect(document.getElementById('flow-story')).toBeInTheDocument();
    expect(document.getElementById('features')).toBeInTheDocument();
    expect(document.getElementById('how-it-works')).toBeInTheDocument();
    expect(document.getElementById('about')).toBeInTheDocument();
    expect(document.getElementById('join-cityscope')).toBeInTheDocument();
  });

  it('navigates from Landing Login button to /login', async () => {
    render(<App />);

    const loginLinks = await screen.findAllByRole('link', { name: 'Login' });
    fireEvent.click(loginLinks[0]);

    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
  });

  it('blocks unauthenticated visitors from accessing /admin and redirects to /login', async () => {
    window.history.pushState({}, '', '/admin/issues');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
  });

  it('refuses a citizen session from accessing /admin', async () => {
    window.history.pushState({}, '', '/admin');
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'cit-1', email: 'citizen@test.com' } } },
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'cit-1', full_name: 'Citizen User', role: 'citizen', language: 'en' },
      error: null,
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('switches landing page language seamlessly between English and Hindi', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'Your City. Your Voice. Real Change.' })
    ).toBeInTheDocument();

    const hindiButtons = screen.getAllByRole('button', { name: 'हिन्दी' });
    fireEvent.click(hindiButtons[0]);

    expect(
      await screen.findByRole('heading', { name: 'आपका शहर। आपकी आवाज़। वास्तविक बदलाव।' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'बेहतर मोहल्लों की शुरुआत आपसे होती है।' })
    ).toBeInTheDocument();
  });

  it('toggles accessible mobile navigation menu and allows selecting Flow story beats', async () => {
    render(<App />);
    const menuBtn = await screen.findByRole('button', { name: 'Open navigation menu' });
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuBtn);
    expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('mobile-landing-menu')).toBeInTheDocument();

    const cityscapeBeatBtn = screen.getByRole('button', { name: /The Illustrated City/i });
    const photoBeatBtn = screen.getByRole('button', { name: /Capturing Visual Proof/i });
    expect(photoBeatBtn.className).toContain('blur-[3px]');

    fireEvent.click(photoBeatBtn);
    expect(photoBeatBtn.className).toContain('border-[#286D67]');
    expect(photoBeatBtn.className).toContain('blur-0');
    expect(cityscapeBeatBtn.className).toContain('blur-[3px]');
    expect(screen.queryByRole('button', { name: /Pause story video|Play story video/i })).not.toBeInTheDocument();

    const step1Btn = screen.getByRole('button', { name: /1\. Report\./i });
    const step2Btn = screen.getByRole('button', { name: /2\. Community supports\./i });
    const step3Btn = screen.getByRole('button', { name: /3\. Authorities resolve\./i });
    fireEvent.click(step1Btn);
    expect(step1Btn.className).toContain('blur-0');
    expect(step2Btn.className).toContain('blur-[2px]');
    expect(step3Btn.className).toContain('blur-[2px]');
    fireEvent.click(step2Btn);
    expect(step2Btn.className).toContain('blur-0');
    expect(step1Btn.className).toContain('blur-[2px]');
    expect(step3Btn.className).toContain('blur-[2px]');
  });

  it('toggles between light mode and dark mode and persists preference', async () => {
    render(<App />);

    const toggleButtons = await screen.findAllByRole('button', { name: 'Switch to dark mode' });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(toggleButtons[0]);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem('cityscope_theme')).toBe('dark');

    const lightButtons = screen.getAllByRole('button', { name: 'Switch to light mode' });
    fireEvent.click(lightButtons[0]);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem('cityscope_theme')).toBe('light');
  });

  it('autoplays the Flow video when scrolled into view and pauses when scrolled away', async () => {
    const originalIO = globalThis.IntersectionObserver;
    const observers = new Map<Element, IntersectionObserverCallback>();

    class MockIntersectionObserver {
      private cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb;
      }
      observe(el: Element) {
        observers.set(el, this.cb);
      }
      unobserve(el: Element) {
        observers.delete(el);
      }
      disconnect() {}
      takeRecords() {
        return [];
      }
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [0.35];
    }

    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    try {
      render(<App />);
      await screen.findByRole('heading', { name: 'From One Citizen Photo to Community Action.' });

      const flowSection = document.getElementById('flow-story')!;
      const flowCallback = observers.get(flowSection);
      const video = document.querySelector('video') as HTMLVideoElement;
      const playSpy = vi.spyOn(video, 'play').mockResolvedValue(undefined);
      const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => {});

      expect(flowCallback).toBeDefined();
      flowCallback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(video.muted).toBe(true);

      flowCallback!([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(pauseSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.IntersectionObserver = originalIO;
    }
  });
});
