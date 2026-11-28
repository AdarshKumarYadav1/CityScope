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

  it('renders public landing page at / without authentication', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Your City. Your Voice. Real Change.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Better Cities Begin With Better Connections.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Everything Your City Needs to Move Forward.' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Your Neighbourhood Deserves Better.' })
    ).toBeInTheDocument();

    // Section anchors match navbar links
    expect(document.getElementById('hero')).toBeInTheDocument();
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
      screen.getByRole('heading', { name: 'आपका मोहल्ला बेहतर का हकदार है।' })
    ).toBeInTheDocument();
  });

  it('toggles accessible mobile navigation menu and switches Impact pillar tabs', async () => {
    render(<App />);
    const menuBtn = await screen.findByRole('button', { name: 'Open navigation menu' });
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuBtn);
    expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('mobile-landing-menu')).toBeInTheDocument();

    // Switch City Impact pillar tab
    const priorityTab = screen.getByRole('tab', { name: /Priority-Based Issue Management/i });
    fireEvent.click(priorityTab);
    expect(priorityTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByText(
        'Weighted across report count, people affected, severity, pending days, and urgency'
      )
    ).toBeInTheDocument();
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
});
