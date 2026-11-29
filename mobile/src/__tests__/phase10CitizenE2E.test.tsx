import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { RegisterScreen } from '../screens/RegisterScreen';
import { ReportScreen } from '../screens/ReportScreen';
import { MyReportsScreen } from '../screens/MyReportsScreen';

const mockSignUp = jest.fn();
const mockGetSession = jest.fn();
const mockOnAuthStateChange = jest.fn();
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockFunctionsInvoke = jest.fn();
const mockUpload = jest.fn();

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
    coords: { latitude: 23.2335, longitude: 77.4345 },
  }),
  Accuracy: { Balanced: 3 },
}));

jest.mock('expo-image-picker', () => ({
  getMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///tmp/photo.jpg', type: 'image', mimeType: 'image/jpeg', fileSize: 120000 }],
  }),
  MediaTypeOptions: { All: 'All', Images: 'Images', Videos: 'Videos' },
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn().mockResolvedValue({ uri: 'file:///tmp/compressed.jpg' }),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: jest.fn().mockResolvedValue({ exists: true, size: 95000 }),
  readAsStringAsync: jest.fn().mockResolvedValue('AQIDBA=='),
  EncodingType: { Base64: 'base64' },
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
      signUp: (...args: unknown[]) => mockSignUp(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    functions: { invoke: (...args: unknown[]) => mockFunctionsInvoke(...args) },
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => mockUpload(...args),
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

describe('Phase 10 Citizen Portal End-to-End Workflows (Workflows 1 & 2)', () => {
  let sharedReportCount = 0;
  let submittedIssues: Array<Record<string, unknown>> = [];

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');

    sharedReportCount = 0;
    submittedIssues = [];

    mockUpload.mockResolvedValue({ error: null });
    mockFunctionsInvoke.mockResolvedValue({
      data: {
        ok: true,
        location_name: 'MP Nagar Zone 1, Bhopal',
        locality: 'MP Nagar',
      },
      error: null,
    });
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'cit-e2e-1', email: 'asha@citizen.in' },
        session: { user: { id: 'cit-e2e-1', email: 'asha@citizen.in' } },
      },
      error: null,
    });
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'cit-e2e-1', email: 'asha@citizen.in' } } },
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
                    id: 'cit-e2e-1',
                    full_name: 'Asha Citizen',
                    role: 'citizen',
                    language: 'en',
                    is_active: true,
                  },
                  error: null,
                }),
            }),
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
                      id: 'cat-roads',
                      slug: 'roads-potholes',
                      name_en: 'Roads & Potholes',
                      name_hi: 'सड़क और गड्ढे',
                      is_individual: false,
                      sort_order: 1,
                    },
                  ],
                  error: null,
                }),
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
                    id: 'city-bhopal',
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
      if (table === 'departments') {
        return {
          select: () => ({
            order: () => Promise.resolve({ data: [{ id: 'dept-roads', name_en: 'Roads', name_hi: 'सड़क' }], error: null }),
          }),
        };
      }
      if (table === 'settings') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  { key: 'report_limits', value: { title_max_length: 120, description_max_length: 1000, max_media_per_report: 1 } },
                  { key: 'media_limits', value: { max_image_kb: 1024, max_video_seconds: 30, max_video_mb: 25 } },
                  { key: 'people_affected_options', value: [1, 5, 10, 25, 50, 100] },
                  { key: 'map_tile_url', value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
                  { key: 'map_tile_attribution', value: '© OpenStreetMap' },
                ],
                error: null,
              }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
          order: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    });

    mockRpc.mockImplementation((fn: string, params?: Record<string, unknown>) => {
      if (fn === 'find_similar_issues') {
        if (submittedIssues.length === 0) {
          return Promise.resolve({ data: [], error: null });
        }
        return Promise.resolve({
          data: [
            {
              issue_id: 'iss-cit-1',
              category_id: 'cat-roads',
              title: 'Deep junction pothole',
              status: 'reported',
              supporter_count: 0,
              report_count: sharedReportCount,
              total_people_affected: 10,
              distance_meters: 15,
              location_name: 'MP Nagar Zone 1, Bhopal',
              locality: 'MP Nagar',
              is_title_similar: true,
              is_individual: false,
              created_at: '2026-11-29T08:00:00Z',
              already_supported: false,
              is_own_issue: false,
            },
          ],
          error: null,
        });
      }
      if (fn === 'submit_report') {
        if (!params?.p_issue_id) {
          sharedReportCount = 1;
          submittedIssues = [
            {
              issue_id: 'iss-cit-1',
              city_id: 'city-bhopal',
              category_id: 'cat-roads',
              department_id: 'dept-roads',
              title: params?.p_title,
              status: 'reported',
              resolution_note: null,
              rejection_reason: null,
              created_at: '2026-11-29T08:00:00Z',
              verified_at: null,
              resolved_at: null,
              is_individual: false,
              locality: 'MP Nagar',
              location_name: 'MP Nagar Zone 1, Bhopal',
              latitude: 23.2335,
              longitude: 77.4345,
              my_report_id: 'rep-1',
              my_report_kind: 'original',
              my_description: params?.p_description,
              my_urgency: 2,
              my_people_affected: 1,
              my_reported_at: '2026-11-29T08:00:00Z',
              report_count: 1,
              supporter_count: 0,
              total_people_affected: 1,
            },
          ];
          return Promise.resolve({
            data: [
              {
                issue_id: 'iss-cit-1',
                report_id: 'rep-1',
                kind: 'original',
                report_count: 1,
                supporter_count: 0,
                total_people_affected: 1,
              },
            ],
            error: null,
          });
        }
        sharedReportCount += 1;
        return Promise.resolve({
          data: [
            {
              issue_id: params.p_issue_id,
              report_id: 'rep-2',
              kind: 'support',
              report_count: sharedReportCount,
              supporter_count: sharedReportCount - 1,
              total_people_affected: 11,
            },
          ],
          error: null,
        });
      }
      if (fn === 'get_my_reported_issues') {
        return Promise.resolve({ data: submittedIssues, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });
  });

  it('Workflows 1 & 2: Citizen registration -> report + GPS + geocode + media -> duplicate detection & "I Face This Too" support', async () => {
    // 1. Registration
    mockGetSession.mockResolvedValueOnce({ data: { session: null } });
    const regNav = makeNav('Register');
    const regView = await render(
      <AuthProvider>
        <RegisterScreen navigation={regNav} route={{ key: 'r', name: 'Register' }} />
      </AuthProvider>
    );
    await fireEvent.changeText(
      await regView.findByPlaceholderText('Enter your full name'),
      'Asha Citizen'
    );
    await fireEvent.changeText(
      regView.getByPlaceholderText('you@example.com'),
      'asha@citizen.in'
    );
    await fireEvent.changeText(regView.getByPlaceholderText('Enter your password'), 'SecurePass123');
    await fireEvent.press(regView.getByText('Register'));
    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledTimes(1);
    });

    // 2. Citizen 1 submits issue + GPS + reverse geocode + photo upload -> visible in MyReports
    const repNav = makeNav('Report') as { navigate: jest.Mock; goBack: jest.Mock };
    const repView = await render(
      <AuthProvider>
        <ReportScreen navigation={repNav as never} route={{ key: 'rep1', name: 'Report' }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(repView.getByText('MP Nagar Zone 1, Bhopal')).toBeTruthy();
    });

    await fireEvent.press(repView.getByText('Select a category'));
    await fireEvent.press(await repView.findByText('Roads & Potholes'));
    await fireEvent.changeText(
      repView.getByPlaceholderText('Short summary of the problem'),
      'Deep junction pothole'
    );
    await fireEvent.press(repView.getByText('Choose from Gallery'));

    await waitFor(() => {
      expect(repView.getByText(/Photo attached/)).toBeTruthy();
    });

    await fireEvent.press(repView.getByText('Submit Report'));
    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalledTimes(1);
      expect(submittedIssues.length).toBe(1);
      expect(sharedReportCount).toBe(1);
    });

    // Check issue appears in MyReportsScreen
    const myNav = makeNav('MyReports');
    const myView = await render(
      <AuthProvider>
        <MyReportsScreen navigation={myNav} route={{ key: 'my1', name: 'MyReports' }} />
      </AuthProvider>
    );
    expect(await myView.findByText('Deep junction pothole')).toBeTruthy();

    // 3. Citizen 2 submits similar issue -> duplicate modal opens -> "I Face This Too" updates report_count = 2
    const rep2Nav = makeNav('Report');
    const rep2View = await render(
      <AuthProvider>
        <ReportScreen navigation={rep2Nav} route={{ key: 'rep2', name: 'Report' }} />
      </AuthProvider>
    );
    await waitFor(() => {
      expect(rep2View.getByText('MP Nagar Zone 1, Bhopal')).toBeTruthy();
    });
    await fireEvent.press(rep2View.getByText('Select a category'));
    await fireEvent.press(await rep2View.findByText('Roads & Potholes'));
    await fireEvent.changeText(
      rep2View.getByPlaceholderText('Short summary of the problem'),
      'Signal junction pothole'
    );
    await fireEvent.press(rep2View.getByText('Submit Report'));

    expect(await rep2View.findByText('Similar Issues Nearby')).toBeTruthy();
    await fireEvent.press(rep2View.getByText('I Face This Too'));
    await fireEvent.press(await rep2View.findByText('Confirm Support'));

    await waitFor(() => {
      expect(sharedReportCount).toBe(2);
    });
  });
});
