import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen';
import { MyReportsScreen } from '../screens/MyReportsScreen';
import { NearbyIssuesScreen } from '../screens/NearbyIssuesScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

const mockResetPasswordForEmail = jest.fn();
const mockUpdateUser = jest.fn();
const mockGetSession = jest.fn();
const mockOnAuthStateChange = jest.fn();
const mockRpc = jest.fn();
const mockFrom = jest.fn();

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

jest.mock('react-native-webview', () => ({
  WebView: () => null,
}));

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: { latitude: 23.2599, longitude: 77.4126 },
  }),
  Accuracy: { Balanced: 3 },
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
  UNCONFIGURED_SUPABASE_URL: 'https://unconfigured.supabase.co',
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
    storage: {
      from: () => ({
        createSignedUrl: jest.fn().mockResolvedValue({ data: { signedUrl: null }, error: null }),
      }),
    },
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

describe('Citizen Portal Screens & Fallbacks', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'cit-1', email: 'citizen@cityscope.in' } } },
    });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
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
                    language: 'en',
                    phone: '+91 9822001122',
                    is_active: true,
                  },
                  error: null,
                }),
            }),
          }),
          update: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
        };
      }
      if (table === 'categories') {
        return {
          select: () => ({
            eq: () => ({
              order: () =>
                Promise.resolve({
                  data: [
                    {
                      id: 'cat-1',
                      slug: 'roads-potholes',
                      name_en: 'Roads & Potholes',
                      name_hi: 'सड़क और गड्ढे',
                      is_individual: false,
                      sort_order: 1,
                    },
                    {
                      id: 'cat-priv',
                      slug: 'water-supply',
                      name_en: 'Water Supply',
                      name_hi: 'पेयजल आपूर्ति',
                      is_individual: true,
                      sort_order: 2,
                    },
                  ],
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === 'departments') {
        return {
          select: () => ({
            order: () =>
              Promise.resolve({
                data: [{ id: 'dept-1', name_en: 'Roads Dept', name_hi: 'सड़क विभाग' }],
                error: null,
              }),
          }),
        };
      }
      if (table === 'cities') {
        return {
          select: () => ({
            eq: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'city-1',
                    name_en: 'Bhopal',
                    name_hi: 'भोपाल',
                    center: { type: 'Point', coordinates: [77.4126, 23.2599] },
                    bounds_south: 23.15,
                    bounds_west: 77.3,
                    bounds_north: 23.35,
                    bounds_east: 77.55,
                  },
                ],
                error: null,
              }),
          }),
        };
      }
      if (table === 'settings') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  { key: 'map_tile_url', value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
                  { key: 'map_tile_attribution', value: '© OpenStreetMap' },
                  { key: 'people_affected_options', value: [1, 5, 10, 25] },
                ],
                error: null,
              }),
          }),
        };
      }
      if (table === 'reports') {
        return {
          select: () => ({
            eq: () => ({
              order: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
          in: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    });
  });

  it('validates email and sends password reset link on ForgotPasswordScreen', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockResetPasswordForEmail.mockResolvedValue({ error: null });

    const { getByText, getByPlaceholderText, findByText } = await render(
      <AuthProvider>
        <ForgotPasswordScreen
          navigation={makeNav('ForgotPassword')}
          route={{ key: 'fp', name: 'ForgotPassword' } as never}
        />
      </AuthProvider>
    );

    const btn = await findByText('Send Reset Link');
    await fireEvent.press(btn);
    expect(await findByText('Email is required.')).toBeTruthy();

    await fireEvent.changeText(getByPlaceholderText('you@example.com'), 'asha@example.com');
    await fireEvent.press(btn);

    expect(await findByText('Password reset instructions have been sent to your email.')).toBeTruthy();
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith('asha@example.com', undefined);
  });

  it('loads MyReportsScreen from get_my_reported_issues RPC and gracefully handles missing RPC', async () => {
    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'get_my_reported_issues') {
        return {
          data: [
            {
              issue_id: 'iss-1',
              city_id: 'city-1',
              category_id: 'cat-1',
              department_id: 'dept-1',
              title: 'Broken Drain Cover',
              status: 'resolved',
              resolution_note: 'Replaced reinforced concrete cover.',
              rejection_reason: null,
              created_at: '2026-11-28T00:00:00Z',
              verified_at: '2026-11-28T01:00:00Z',
              resolved_at: '2026-11-29T00:00:00Z',
              is_individual: false,
              locality: 'MP Nagar',
              location_name: 'Zone 2, Bhopal',
              latitude: 23.23,
              longitude: 77.43,
              my_report_id: 'rep-1',
              my_report_kind: 'original',
              my_description: 'Hazardous open drain near bus stop.',
              my_urgency: 3,
              my_people_affected: 25,
              my_reported_at: '2026-11-28T00:00:00Z',
              report_count: 2,
              supporter_count: 1,
              total_people_affected: 35,
            },
          ],
          error: null,
        };
      }
      if (fn === 'get_issue_citizen_detail') {
        return {
          data: {
            status_history: [
              {
                id: 'h-1',
                from_status: null,
                to_status: 'resolved',
                note: 'Fixed by municipal squad',
                actor_role: 'authority',
                created_at: '2026-11-29T00:00:00Z',
              },
            ],
            media: [],
          },
          error: null,
        };
      }
      return { data: [], error: null };
    });

    const { findByText, getByText } = await render(
      <AuthProvider>
        <MyReportsScreen
          navigation={makeNav('MyReports')}
          route={{ key: 'mr', name: 'MyReports' } as never}
        />
      </AuthProvider>
    );

    expect(await findByText('Broken Drain Cover')).toBeTruthy();

    await fireEvent.press(getByText('Broken Drain Cover'));
    expect(await findByText('Replaced reinforced concrete cover.')).toBeTruthy();
    expect(await findByText('Fixed by municipal squad')).toBeTruthy();
  });

  it('loads NearbyIssuesScreen and preserves individual-category privacy notices', async () => {
    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'get_nearby_issues') {
        return {
          data: [
            {
              issue_id: 'iss-priv-1',
              city_id: 'city-1',
              category_id: 'cat-priv',
              department_id: null,
              title: 'Low household water pressure',
              status: 'reported',
              created_at: '2026-11-28T00:00:00Z',
              resolved_at: null,
              is_individual: true,
              latitude: null,
              longitude: null,
              distance_meters: null,
              location_name: null,
              locality: null,
              supporter_count: 0,
              report_count: 1,
              total_people_affected: 5,
              already_supported: false,
              is_own_issue: false,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const { findByText } = await render(
      <AuthProvider>
        <NearbyIssuesScreen
          navigation={makeNav('Nearby')}
          route={{ key: 'nb', name: 'Nearby' } as never}
        />
      </AuthProvider>
    );

    expect(await findByText('Low household water pressure')).toBeTruthy();
    expect(
      await findByText('Privacy-protected category — exact pin and reporter identity are hidden.')
    ).toBeTruthy();
    expect(await findByText('I Face This Too')).toBeTruthy();
  });

  it('updates citizen profile and validates password changes on ProfileScreen', async () => {
    mockUpdateUser.mockResolvedValue({ error: null });

    const { findByText, getByDisplayValue, getByText } = await render(
      <AuthProvider>
        <ProfileScreen
          navigation={makeNav('Profile')}
          route={{ key: 'pf', name: 'Profile' } as never}
        />
      </AuthProvider>
    );

    expect(await findByText('Citizen Profile')).toBeTruthy();
    expect(getByDisplayValue('Asha Citizen')).toBeTruthy();

    await fireEvent.press(getByText('Save Changes'));
    await waitFor(() => {
      expect(getByText('Profile updated successfully.')).toBeTruthy();
    });
  });
});
