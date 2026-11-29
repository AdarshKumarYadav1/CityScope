import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import App from '../../App';
import i18n from '../i18n';

const mockSignInWithPassword = jest.fn();
const mockSignUp = jest.fn();
const mockSignOut = jest.fn();
const mockGetSession = jest.fn();
const mockOnAuthStateChange = jest.fn();
const mockProfileSelectSingle = jest.fn();
const mockProfileUpdateEq = jest.fn();

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('react-native-webview', () => ({
  WebView: () => null,
}));

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    rpc: () => Promise.resolve({ data: [], error: null }),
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
      if (table === 'categories' || table === 'cities' || table === 'departments') {
        return {
          select: () => ({
            eq: () => ({
              order: () => Promise.resolve({ data: [], error: null }),
              then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
            }),
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        };
      }
      if (table === 'settings') {
        return {
          select: () => ({
            in: () => Promise.resolve({ data: [], error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      };
    },
  },
}));

describe('Mobile Phase 2 Auth & Language', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockProfileUpdateEq.mockResolvedValue({ error: null });
  });

  it('validates required email, email format, and required password on login', async () => {
    const { getByText, getByPlaceholderText, findByText } = await render(<App />);

    const signInBtn = await findByText('Sign In');
    await fireEvent.press(signInBtn);
    expect(await findByText('Email is required.')).toBeTruthy();

    await fireEvent.changeText(getByPlaceholderText('you@example.com'), 'invalid-email');
    await fireEvent.press(getByText('Sign In'));
    expect(await findByText('Please enter a valid email address.')).toBeTruthy();

    await fireEvent.changeText(getByPlaceholderText('you@example.com'), 'citizen@test.com');
    await fireEvent.press(getByText('Sign In'));
    expect(await findByText('Password is required.')).toBeTruthy();
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it('lands on Community Feed after sign in, switches language + updates profile, and opens Dashboard', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'cit-1', email: 'citizen@test.com' },
        session: { user: { id: 'cit-1', email: 'citizen@test.com' } },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'cit-1', full_name: 'Asha', role: 'citizen', language: 'en' },
      error: null,
    });

    const { getByText, getByPlaceholderText, findByText } = await render(<App />);

    await findByText('Sign In');
    await fireEvent.changeText(getByPlaceholderText('you@example.com'), 'citizen@test.com');
    await fireEvent.changeText(getByPlaceholderText('Enter your password'), 'pass123');
    await fireEvent.press(getByText('Sign In'));

    // Requirement 1: Community Feed is the first screen immediately after login
    expect(await findByText('Community Feed')).toBeTruthy();
    expect(getByText('Asha')).toBeTruthy();

    await fireEvent.press(getByText('हिन्दी'));

    await waitFor(() => {
      expect(getByText('सामुदायिक फ़ीड')).toBeTruthy();
    });
    expect(mockProfileUpdateEq).toHaveBeenCalledWith({ language: 'hi' }, 'id', 'cit-1');

    // Dashboard remains reachable from navigation
    await fireEvent.press(getByText('डैशबोर्ड'));
    expect(await findByText('स्वागत है, Asha')).toBeTruthy();
  });

  it('defers profile lookup out of onAuthStateChange callback to avoid deadlock', async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    mockOnAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authCallback = cb;
      return { data: { subscription: { unsubscribe: jest.fn() } } };
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: 'cit-2', full_name: 'Vikram', role: 'citizen', language: 'en' },
      error: null,
    });

    const { findByText } = await render(<App />);
    await findByText('Sign In');

    authCallback?.('SIGNED_IN', { user: { id: 'cit-2', email: 'v@test.com' } });
    expect(mockProfileSelectSingle).not.toHaveBeenCalled();

    expect(await findByText('Community Feed')).toBeTruthy();
    expect(await findByText('Vikram')).toBeTruthy();
  });

  it('toggles password visibility and supports hackathon demo login on Citizen LoginScreen', async () => {
    const prevEmail = process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL;
    const prevPassword = process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD;
    delete process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL;
    delete process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD;

    try {
      const { getByText, findByText } = await render(<App />);
      const demoBtn = await findByText('Demo Login (Hackathon)');

      await fireEvent.press(getByText('Show'));
      expect(await findByText('Hide')).toBeTruthy();

      await fireEvent.press(demoBtn);
      expect(
        await findByText(
          'Demo credentials are not configured. Set EXPO_PUBLIC_DEMO_CITIZEN_EMAIL and EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD in mobile/.env to enable one-click demo login.'
        )
      ).toBeTruthy();

      process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL = 'demo-citizen@chaukascitizen.gov';
      process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD = 'citizen-demo-pass';
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'cit-demo', email: 'demo-citizen@chaukascitizen.gov' },
          session: { user: { id: 'cit-demo', email: 'demo-citizen@chaukascitizen.gov' } },
        },
        error: null,
      });
      mockProfileSelectSingle.mockResolvedValue({
        data: { id: 'cit-demo', full_name: 'Demo Citizen', role: 'citizen', language: 'en' },
        error: null,
      });

      await fireEvent.press(demoBtn);
      expect(await findByText('Community Feed')).toBeTruthy();
      expect(await findByText('Demo Citizen')).toBeTruthy();
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'demo-citizen@chaukascitizen.gov',
        password: 'citizen-demo-pass',
      });
    } finally {
      if (prevEmail === undefined) delete process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL;
      else process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL = prevEmail;
      if (prevPassword === undefined) delete process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD;
      else process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD = prevPassword;
    }
  });
});
