import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { NotificationsScreen } from '../screens/NotificationsScreen';

const mockGetSession = jest.fn();
const mockOnAuthStateChange = jest.fn();
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockUpdateEq2 = jest.fn();
const mockUpdateIs = jest.fn();
let currentProfileLanguage: 'en' | 'hi' = 'en';

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const mock = require('react-native-safe-area-context/jest/mock').default;
  return {
    ...mock,
    SafeAreaView: ({ children, ...props }: { children: React.ReactNode }) =>
      ReactActual.createElement(View, props, children),
  };
});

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
  UNCONFIGURED_SUPABASE_URL: 'https://unconfigured.supabase.co',
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

function makeNav(name: string) {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    pop: jest.fn(),
    setOptions: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
    removeListener: jest.fn(),
    canGoBack: () => true,
    getState: () => ({ routes: [{ name }] }),
  } as unknown as never;
}

const SAMPLE_NOTIFICATIONS = [
  {
    id: 'n-1',
    user_id: 'cit-1',
    issue_id: 'iss-100',
    type: 'resolved',
    created_at: '2026-11-29T08:00:00Z',
    read_at: null,
  },
  {
    id: 'n-2',
    user_id: 'cit-1',
    issue_id: 'iss-101',
    type: 'in_progress',
    created_at: '2026-11-28T10:00:00Z',
    read_at: '2026-11-28T11:00:00Z',
  },
];

describe('Phase 8: Citizen Notifications Center', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    currentProfileLanguage = 'en';
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'cit-1', email: 'citizen@cityscope.in' } } },
    });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });

    mockUpdateEq2.mockResolvedValue({ error: null });
    mockUpdateIs.mockResolvedValue({ error: null });

    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_my_reported_issues') {
        return Promise.resolve({
          data: [
            {
              issue_id: 'iss-100',
              title: 'Streetlight outage near Ward 12',
              status: 'resolved',
              locality: 'MP Nagar',
              is_individual: false,
            },
          ],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: 'cit-1',
                    full_name: 'Asha Citizen',
                    role: 'citizen',
                    language: currentProfileLanguage,
                    is_active: true,
                  },
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === 'notifications') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => Promise.resolve({ data: SAMPLE_NOTIFICATIONS, error: null }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: (...args: unknown[]) => mockUpdateEq2(...args),
              is: (...args: unknown[]) => mockUpdateIs(...args),
            }),
          }),
        };
      }
      if (table === 'issues_public') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'iss-101',
                    title: 'Burst private water pipe',
                    status: 'in_progress',
                    locality: 'Hidden Private St',
                    is_individual: true,
                  },
                ],
                error: null,
              }),
          }),
        };
      }
      return { select: () => Promise.resolve({ data: [], error: null }) };
    });
  });

  it('loads citizen notifications, filters unread, masks individual locality, marks read, and navigates to IssueDetail', async () => {
    const nav = makeNav('Notifications') as { navigate: jest.Mock };
    const { findByText, getByText, getAllByText, queryByText } = await render(
      <AuthProvider>
        <NotificationsScreen navigation={nav as never} route={{ key: 'k', name: 'Notifications' }} />
      </AuthProvider>
    );

    expect(await findByText('Issue Resolved')).toBeTruthy();
    expect(getByText('Streetlight outage near Ward 12 • MP Nagar')).toBeTruthy();
    // Individual-category issue from issues_public has locality masked
    expect(getByText('Burst private water pipe')).toBeTruthy();
    expect(queryByText(/Hidden Private St/)).toBeNull();

    // Filter to Unread only
    await fireEvent.press(getByText('Unread (1)'));
    await waitFor(() => {
      expect(queryByText('Burst private water pipe')).toBeNull();
      expect(getByText('Streetlight outage near Ward 12 • MP Nagar')).toBeTruthy();
    });

    // Mark single unread notification read
    await fireEvent.press(getByText('Mark Read'));
    await waitFor(() => {
      expect(mockUpdateEq2).toHaveBeenCalledWith('user_id', 'cit-1');
    });

    // Switch back to All filter & open issue detail
    await fireEvent.press(getByText('All (2)'));
    await waitFor(() => {
      expect(getAllByText('Open Issue').length).toBeGreaterThanOrEqual(1);
    });
    await fireEvent.press(getAllByText('Open Issue')[0]);
    expect(nav.navigate).toHaveBeenCalledWith('IssueDetail', { issueId: 'iss-100' });
  });

  it('supports Mark All Read and Hindi translations cleanly', async () => {
    currentProfileLanguage = 'hi';
    await i18n.changeLanguage('hi');
    const nav = makeNav('Notifications') as { navigate: jest.Mock };
    const { findByText, getByText } = await render(
      <AuthProvider>
        <NotificationsScreen navigation={nav as never} route={{ key: 'k', name: 'Notifications' }} />
      </AuthProvider>
    );

    expect(await findByText('समस्या हल हो गई')).toBeTruthy();
    await fireEvent.press(getByText('सभी पठित चिह्नित करें'));

    await waitFor(() => {
      expect(mockUpdateIs).toHaveBeenCalledWith('read_at', null);
    });
  });
});
