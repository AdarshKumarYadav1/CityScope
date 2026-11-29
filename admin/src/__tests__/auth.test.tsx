import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';

const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockProfileUpdateEq = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: () => mockProfileSelectSingle(),
            }),
          }),
          update: (values: unknown) => ({
            eq: (...args: unknown[]) => mockProfileUpdateEq(values, ...args),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  },
}));

describe('Admin Phase 2 Auth, Guard & Language', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.history.pushState({}, '', '/login');
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockProfileUpdateEq.mockResolvedValue({ error: null });
  });

  it('validates required email, email format, and required password', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email is required.');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter a valid email address.');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@city.gov' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Password is required.');
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it('refuses a citizen account, signs out, and shows not-authorized message', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'user-1', email: 'citizen@test.com' },
        session: { user: { id: 'user-1', email: 'citizen@test.com' } },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'user-1', full_name: 'Citizen', role: 'citizen', language: 'en' },
      error: null,
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'citizen@test.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account is not authorized to access the admin dashboard.'
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('refuses a citizen account even when onAuthStateChange fires SIGNED_IN during signIn', async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authCallback = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    const fakeSession = { user: { id: 'user-1', email: 'citizen@test.com' } };
    mockSignInWithPassword.mockImplementation(async () => {
      authCallback?.('SIGNED_IN', fakeSession);
      return { data: { user: fakeSession.user, session: fakeSession }, error: null };
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'user-1', full_name: 'Citizen', role: 'citizen', language: 'en' },
      error: null,
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'citizen@test.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account is not authorized to access the admin dashboard.'
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('allows an admin account through and switches language + updates profile', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'admin-1', email: 'admin@city.gov' },
        session: { user: { id: 'admin-1', email: 'admin@city.gov' } },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'admin-1', full_name: 'Municipal Admin', role: 'admin', language: 'en' },
      error: null,
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@city.gov' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'adminpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Welcome, Municipal Admin')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    await waitFor(() => {
      expect(screen.getByText('स्वागत है, Municipal Admin')).toBeInTheDocument();
    });
    expect(mockProfileUpdateEq).toHaveBeenCalledWith({ language: 'hi' }, 'id', 'admin-1');
  });

  it('defers profile lookup out of onAuthStateChange callback (avoids deadlock) and enforces admin guard', async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authCallback = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'cit-2', full_name: 'Citizen 2', role: 'citizen', language: 'en' },
      error: null,
    });

    render(<App />);
    await screen.findByRole('button', { name: 'Sign In' });

    // Invoke onAuthStateChange synchronously: profile lookup must not run synchronously inside callback
    authCallback?.('SIGNED_IN', { user: { id: 'cit-2', email: 'c2@test.com' } });
    expect(mockProfileSelectSingle).not.toHaveBeenCalled();

    // Deferred tick runs profile lookup and signs out non-admin
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account is not authorized to access the admin dashboard.'
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('toggles password visibility via the eye button and triggers hackathon demo login when configured', async () => {
    render(<App />);
    const passwordInput = await screen.findByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: 'Show password' });
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');

    const hideBtn = screen.getByRole('button', { name: 'Hide password' });
    fireEvent.click(hideBtn);
    expect(passwordInput).toHaveAttribute('type', 'password');

    // Without env vars configured, informs user clearly without bypassing auth
    fireEvent.click(screen.getByRole('button', { name: 'Demo Login (Hackathon)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo credentials are not configured.');

    // With demo env configured, calls real signInWithPassword flow
    vi.stubEnv('VITE_DEMO_ADMIN_EMAIL', 'demo@chaukas.gov');
    vi.stubEnv('VITE_DEMO_ADMIN_PASSWORD', 'demo-pass');
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'demo-1', email: 'demo@chaukas.gov' },
        session: { user: { id: 'demo-1', email: 'demo@chaukas.gov' } },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'demo-1', full_name: 'Demo Admin', role: 'admin', language: 'en' },
      error: null,
    });

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Demo Login (Hackathon)' }));
      expect(await screen.findByText('Welcome, Demo Admin')).toBeInTheDocument();
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'demo@chaukas.gov',
        password: 'demo-pass',
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
