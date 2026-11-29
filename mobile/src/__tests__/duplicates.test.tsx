import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { ReportScreen } from '../screens/ReportScreen';
import { SimilarIssuesModal, type SimilarCategoryInfo } from '../components/SimilarIssuesModal';
import {
  findSimilarIssues,
  submitNewIssueReport,
  submitSupportReport,
  type SimilarIssueMatch,
} from '../lib/duplicates';
import { mapDuplicateCheckError, mapSubmitError } from '../lib/reportErrors';
import * as ImagePicker from 'expo-image-picker';

const mockRpc = jest.fn();
const mockUpload = jest.fn();
const mockFrom = jest.fn();
const mockGetSession = jest.fn();
const mockOnAuthStateChange = jest.fn();
const mockInvokeFn = jest.fn();
const mockUploadIssueMedia = jest.fn();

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
    coords: { latitude: 23.2332, longitude: 77.4343 },
  }),
  Accuracy: { Balanced: 3 },
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn().mockResolvedValue({ uri: 'file:///compressed.jpg' }),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: jest.fn().mockResolvedValue({ exists: true, size: 120 * 1024 }),
  readAsStringAsync: jest.fn().mockResolvedValue('AAAA'),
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

jest.mock('../lib/mediaHelper', () => {
  const actual = jest.requireActual('../lib/mediaHelper');
  return {
    ...actual,
    uploadIssueMedia: (...args: unknown[]) => mockUploadIssueMedia(...args),
  };
});

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvokeFn(...args),
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => mockUpload(...args),
      }),
    },
  },
}));

const CAT_ROADS = '11111111-1111-1111-1111-111111111101';
const CAT_WATER = '11111111-1111-1111-1111-111111111104';

const TEST_CATEGORIES = [
  {
    id: CAT_ROADS,
    slug: 'roads-potholes',
    name_en: 'Roads & Potholes',
    name_hi: 'सड़क और गड्ढे',
    is_individual: false,
    sort_order: 1,
  },
  {
    id: CAT_WATER,
    slug: 'water-supply',
    name_en: 'Water Supply',
    name_hi: 'जल आपूर्ति',
    is_individual: true,
    sort_order: 4,
  },
];

const TEST_CITIES = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name_en: 'Bhopal',
    name_hi: 'भोपाल',
    center: { type: 'Point', coordinates: [77.4126, 23.2599] },
    bounds_south: 23.15,
    bounds_west: 77.3,
    bounds_north: 23.35,
    bounds_east: 77.55,
  },
];

const TEST_SETTINGS = [
  {
    key: 'report_limits',
    value: { title_max_length: 120, description_max_length: 1000, max_media_per_report: 1 },
  },
  {
    key: 'media_limits',
    value: { max_image_kb: 1024, max_video_seconds: 30, max_video_mb: 25 },
  },
  {
    key: 'people_affected_options',
    value: [1, 5, 10, 25, 50, 100],
  },
  {
    key: 'map_tile_url',
    value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
  {
    key: 'map_tile_attribution',
    value: '© OpenStreetMap contributors',
  },
];

function setupSupabaseTableMocks() {
  mockGetSession.mockResolvedValue({
    data: { session: { user: { id: 'cit-1', email: 'cit1@test.local' } } },
  });
  mockOnAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: jest.fn() } },
  });
  mockInvokeFn.mockResolvedValue({
    data: { ok: true, location_name: 'MP Nagar, Bhopal', locality: 'MP Nagar' },
    error: null,
  });

  mockFrom.mockImplementation((table: string) => {
    if (table === 'profiles') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: { id: 'cit-1', full_name: 'Asha', role: 'citizen', language: 'en' },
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
            order: () => Promise.resolve({ data: TEST_CATEGORIES, error: null }),
          }),
        }),
      };
    }
    if (table === 'cities') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: TEST_CITIES, error: null }),
        }),
      };
    }
    if (table === 'settings') {
      return {
        select: () => ({
          in: () => Promise.resolve({ data: TEST_SETTINGS, error: null }),
        }),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });
}

function makeNavMock() {
  return {
    goBack: jest.fn(),
    navigate: jest.fn(),
  } as unknown as React.ComponentProps<typeof ReportScreen>['navigation'];
}

const routeMock = {
  key: 'Report-1',
  name: 'Report',
} as React.ComponentProps<typeof ReportScreen>['route'];

describe('Phase 4 Duplicate Detection & Community Support', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockRpc.mockReset();
    mockInvokeFn.mockReset();
    mockUploadIssueMedia.mockReset();
    await i18n.changeLanguage('en');
    setupSupabaseTableMocks();
    mockUploadIssueMedia.mockResolvedValue('cit-1/uploaded.jpg');
  });

  it('maps Phase 4 duplicate and support error codes cleanly', () => {
    expect(mapSubmitError({ message: 'ERR_ALREADY_SUPPORTED' })).toBe('report.alreadySupportedError');
    expect(mapSubmitError({ message: 'ERR_SELF_SUPPORT' })).toBe('report.selfSupportError');
    expect(mapSubmitError({ message: 'ERR_ISSUE_RESOLVED' })).toBe('report.issueResolvedError');
    expect(mapSubmitError({ message: 'ERR_ISSUE_REJECTED' })).toBe('report.issueRejectedError');
    expect(mapSubmitError({ message: 'ERR_ISSUE_NOT_ACTIVE' })).toBe('report.issueNotActiveError');
    expect(mapSubmitError({ message: 'ERR_ISSUE_NOT_FOUND' })).toBe('report.issueNotFoundError');
    expect(mapSubmitError({ message: 'ERR_UNAUTHENTICATED' })).toBe('report.unauthenticatedError');
    expect(mapSubmitError({ message: 'ERR_INVALID_COORDINATES' })).toBe('report.invalidCoordinatesError');
    expect(mapDuplicateCheckError({ message: 'Unexpected server error' })).toBe('report.duplicateCheckError');
    expect(mapDuplicateCheckError({ message: 'ERR_OUTSIDE_CITY' })).toBe('report.outsideCityError');
  });

  it('calls find_similar_issues and submit_report RPC helpers with expected payloads', async () => {
    const match: SimilarIssueMatch = {
      issue_id: 'iss-1',
      category_id: CAT_ROADS,
      title: 'Pothole near gate',
      status: 'reported',
      supporter_count: 2,
      report_count: 3,
      total_people_affected: 15,
      distance_meters: 24.5,
      location_name: 'Zone 1',
      locality: 'MP Nagar',
      is_title_similar: true,
      is_individual: false,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: false,
    };

    mockRpc.mockResolvedValueOnce({ data: [match], error: null });
    const searchRes = await findSimilarIssues({
      categoryId: CAT_ROADS,
      latitude: 23.2332,
      longitude: 77.4343,
      title: '  Pothole near gate  ',
    });
    expect(searchRes).toEqual({ matches: [match], rpcMissing: false });
    expect(mockRpc).toHaveBeenCalledWith('find_similar_issues', {
      p_category_id: CAT_ROADS,
      p_latitude: 23.2332,
      p_longitude: 77.4343,
      p_title: 'Pothole near gate',
    });

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.find_similar_issues' },
    });
    const fallbackSearchRes = await findSimilarIssues({
      categoryId: CAT_ROADS,
      latitude: 23.2332,
      longitude: 77.4343,
      title: 'Pothole near gate',
    });
    expect(fallbackSearchRes).toEqual({ matches: [], rpcMissing: true });

    mockRpc.mockResolvedValueOnce({
      data: [
        {
          issue_id: 'iss-1',
          report_id: 'rep-9',
          kind: 'support',
          report_count: 4,
          supporter_count: 3,
          total_people_affected: 20,
        },
      ],
      error: null,
    });
    const supRes = await submitSupportReport({ issueId: 'iss-1' });
    expect(supRes.supporter_count).toBe(3);
    expect(mockRpc).toHaveBeenCalledWith('submit_report', {
      p_issue_id: 'iss-1',
      p_urgency: null,
      p_people_affected: null,
    });

    mockRpc.mockResolvedValueOnce({
      data: [
        {
          issue_id: 'iss-2',
          report_id: 'rep-10',
          kind: 'original',
          report_count: 1,
          supporter_count: 0,
          total_people_affected: 5,
        },
      ],
      error: null,
    });
    const newRes = await submitNewIssueReport({
      categoryId: CAT_ROADS,
      title: '  Broken road  ',
      description: 'At intersection',
      latitude: 23.2332,
      longitude: 77.4343,
      urgency: 3,
      peopleAffected: 5,
      media: [{ storage_path: 'cit-1/a.jpg' }],
    });
    expect(newRes.issue_id).toBe('iss-2');
    expect(mockRpc).toHaveBeenCalledWith('submit_report', {
      p_issue_id: null,
      p_category_id: CAT_ROADS,
      p_title: 'Broken road',
      p_description: 'At intersection',
      p_latitude: 23.2332,
      p_longitude: 77.4343,
      p_urgency: 3,
      p_people_affected: 5,
      p_media: [{ storage_path: 'cit-1/a.jpg' }],
    });
  });

  it('submits directly via submit_report when no similar issues exist', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const nav = makeNavMock();

    mockRpc
      .mockResolvedValueOnce({ data: [], error: null }) // find_similar_issues
      .mockResolvedValueOnce({
        data: [
          {
            issue_id: 'iss-new',
            report_id: 'rep-new',
            kind: 'original',
            report_count: 1,
            supporter_count: 0,
            total_people_affected: 1,
          },
        ],
        error: null,
      });

    const { findByRole, getByRole, getByPlaceholderText, getByText } = await render(
      <AuthProvider>
        <ReportScreen navigation={nav} route={routeMock} />
      </AuthProvider>
    );

    const catButton = await findByRole('button', { name: 'Category *' });
    await fireEvent.press(catButton);
    await fireEvent.press(getByText('Roads & Potholes'));

    await fireEvent.changeText(
      getByPlaceholderText('Short summary of the problem'),
      'Deep pothole at Zone 1'
    );
    await fireEvent.press(getByRole('button', { name: 'Submit Report' }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('find_similar_issues', {
        p_category_id: CAT_ROADS,
        p_latitude: 23.2332,
        p_longitude: 77.4343,
        p_title: 'Deep pothole at Zone 1',
      });
      expect(mockRpc).toHaveBeenCalledWith('submit_report', expect.objectContaining({
        p_issue_id: null,
        p_category_id: CAT_ROADS,
        p_title: 'Deep pothole at Zone 1',
      }));
    });

    expect(alertSpy).toHaveBeenCalledWith(
      'Report Submitted',
      'Your civic issue report has been saved.',
      expect.any(Array)
    );
    alertSpy.mockRestore();
  });

  it('opens Similar Issues modal without uploading media first, and supports existing issue via I Face This Too', async () => {
    const nav = makeNavMock();
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg', type: 'image' }],
    });

    const nearbyMatch: SimilarIssueMatch = {
      issue_id: 'iss-existing',
      category_id: CAT_ROADS,
      title: 'Large pothole near Zone 1',
      status: 'verified',
      supporter_count: 3,
      report_count: 4,
      total_people_affected: 25,
      distance_meters: 18,
      location_name: 'Zone 1 Main Road',
      locality: 'MP Nagar',
      is_title_similar: true,
      is_individual: false,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: false,
    };

    mockRpc
      .mockResolvedValueOnce({ data: [nearbyMatch], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            issue_id: 'iss-existing',
            report_id: 'rep-support-1',
            kind: 'support',
            report_count: 5,
            supporter_count: 4,
            total_people_affected: 35,
          },
        ],
        error: null,
      });

    const { findByRole, findByText, getByRole, getByPlaceholderText, getByText, getAllByRole } = await render(
      <AuthProvider>
        <ReportScreen navigation={nav} route={routeMock} />
      </AuthProvider>
    );

    await fireEvent.press(await findByRole('button', { name: 'Category *' }));
    await fireEvent.press(getByText('Roads & Potholes'));
    await fireEvent.changeText(
      getByPlaceholderText('Short summary of the problem'),
      'Pothole near Zone 1'
    );

    await fireEvent.press(getByRole('button', { name: 'Choose from Gallery' }));
    expect(await findByText('Photo attached (120 KB)')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Submit Report' }));

    expect(await findByText('Similar Issues Nearby')).toBeTruthy();
    expect(getByText('Large pothole near Zone 1')).toBeTruthy();
    expect(getByText('Verified')).toBeTruthy();
    expect(getByText('3 supporters')).toBeTruthy();
    expect(getByText('~18 m away')).toBeTruthy();
    expect(getByText('MP Nagar')).toBeTruthy();
    expect(getByText('Similar title')).toBeTruthy();

    // Media MUST NOT be uploaded before user decides!
    expect(mockUploadIssueMedia).not.toHaveBeenCalled();

    await fireEvent.press(getByRole('button', { name: 'I Face This Too' }));
    expect(await findByText('Support Existing Issue')).toBeTruthy();

    // Select optional urgency (High) and optional people affected (10) inside modal
    const highChips = getAllByRole('button', { name: 'High' });
    await fireEvent.press(highChips[highChips.length - 1]);
    const tenChips = getAllByRole('button', { name: '10' });
    await fireEvent.press(tenChips[tenChips.length - 1]);

    await fireEvent.press(getByRole('button', { name: 'Confirm Support' }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('submit_report', {
        p_issue_id: 'iss-existing',
        p_urgency: 3,
        p_people_affected: 10,
      });
    });

    // Still never uploaded unnecessary media!
    expect(mockUploadIssueMedia).not.toHaveBeenCalled();

    expect(await findByText('Support Recorded')).toBeTruthy();
    expect(getByText('Updated count: 4 supporters (5 total reports)')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Back to Home' }));
    expect(nav.goBack).toHaveBeenCalledTimes(1);
  });

  it('preserves all form fields & uploads media only when choosing "This is a different issue"', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const nav = makeNavMock();
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg', type: 'image' }],
    });

    const nearbyMatch: SimilarIssueMatch = {
      issue_id: 'iss-existing-2',
      category_id: CAT_ROADS,
      title: 'Old pothole nearby',
      status: 'reported',
      supporter_count: 0,
      report_count: 1,
      total_people_affected: 1,
      distance_meters: 45,
      location_name: null,
      locality: 'MP Nagar',
      is_title_similar: false,
      is_individual: false,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: false,
    };

    mockRpc.mockResolvedValueOnce({ data: [nearbyMatch], error: null });

    const { findByRole, findByText, getByRole, getByPlaceholderText, getByText } = await render(
      <AuthProvider>
        <ReportScreen navigation={nav} route={routeMock} />
      </AuthProvider>
    );

    await fireEvent.press(await findByRole('button', { name: 'Category *' }));
    await fireEvent.press(getByText('Roads & Potholes'));
    await fireEvent.changeText(
      getByPlaceholderText('Short summary of the problem'),
      'Collapsed culvert edge'
    );
    await fireEvent.changeText(
      getByPlaceholderText('Add helpful details for the municipal team'),
      'Dangerous for two-wheelers at night'
    );
    await fireEvent.press(getByRole('button', { name: 'High' }));
    await fireEvent.press(getByRole('button', { name: '25' }));
    await fireEvent.press(getByRole('button', { name: 'Choose from Gallery' }));
    expect(await findByText('Photo attached (120 KB)')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Submit Report' }));
    expect(await findByText('Similar Issues Nearby')).toBeTruthy();
    expect(mockUploadIssueMedia).not.toHaveBeenCalled();

    // Go back to edit report and confirm inputs were NOT cleared
    await fireEvent.press(getByRole('button', { name: 'Edit Report' }));
    expect(getByPlaceholderText('Short summary of the problem').props.value).toBe(
      'Collapsed culvert edge'
    );
    expect(getByPlaceholderText('Add helpful details for the municipal team').props.value).toBe(
      'Dangerous for two-wheelers at night'
    );

    // Re-open similar issues via Submit (mock find_similar_issues again) and choose "This is a different issue"
    mockRpc.mockResolvedValueOnce({ data: [nearbyMatch], error: null });
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          issue_id: 'iss-brand-new',
          report_id: 'rep-brand-new',
          kind: 'original',
          report_count: 1,
          supporter_count: 0,
          total_people_affected: 25,
        },
      ],
      error: null,
    });

    await fireEvent.press(getByRole('button', { name: 'Submit Report' }));
    expect(await findByText('Similar Issues Nearby')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'This is a different issue' }));

    await waitFor(() => {
      expect(mockUploadIssueMedia).toHaveBeenCalledTimes(1);
      expect(mockRpc).toHaveBeenCalledWith('submit_report', {
        p_issue_id: null,
        p_category_id: CAT_ROADS,
        p_title: 'Collapsed culvert edge',
        p_description: 'Dangerous for two-wheelers at night',
        p_latitude: 23.2332,
        p_longitude: 77.4343,
        p_urgency: 3,
        p_people_affected: 25,
        p_media: [{ storage_path: 'cit-1/uploaded.jpg' }],
      });
    });

    alertSpy.mockRestore();
  });

  it('masks distance & locality for individual categories, blocks repeat/self support, and renders in Hindi', async () => {
    await i18n.changeLanguage('hi');

    const categoriesMap = new Map<string, SimilarCategoryInfo>(
      TEST_CATEGORIES.map((c) => [c.id, c])
    );

    const indivMatch: SimilarIssueMatch = {
      issue_id: 'iss-indiv-1',
      category_id: CAT_WATER,
      title: 'सुबह पानी नहीं आ रहा है',
      status: 'reported',
      supporter_count: 2,
      report_count: 3,
      total_people_affected: 12,
      distance_meters: null,
      location_name: null,
      locality: null,
      is_title_similar: true,
      is_individual: true,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: false,
    };

    const alreadySupportedMatch: SimilarIssueMatch = {
      issue_id: 'iss-dup-supported',
      category_id: CAT_ROADS,
      title: 'पहले से समर्थित गड्ढा',
      status: 'assigned',
      supporter_count: 5,
      report_count: 6,
      total_people_affected: 30,
      distance_meters: 12,
      location_name: 'Secret Name',
      locality: 'MP Nagar',
      is_title_similar: false,
      is_individual: false,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: true,
      is_own_issue: false,
    };

    const ownMatch: SimilarIssueMatch = {
      issue_id: 'iss-own',
      category_id: CAT_ROADS,
      title: 'मेरी अपनी रिपोर्ट',
      status: 'in_progress',
      supporter_count: 1,
      report_count: 2,
      total_people_affected: 5,
      distance_meters: 30,
      location_name: null,
      locality: 'Arera Colony',
      is_title_similar: false,
      is_individual: false,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: true,
    };

    // Simulate ERR_ALREADY_SUPPORTED error when confirming support on indivMatch
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'ERR_ALREADY_SUPPORTED' },
    });

    const { getByText, queryByText, queryAllByText, getByRole, findByText } = await render(
      <SimilarIssuesModal
        visible
        issues={[indivMatch, alreadySupportedMatch, ownMatch]}
        categoriesById={categoriesMap}
        peopleAffectedOptions={[1, 5, 10]}
        onClose={jest.fn()}
        onDifferentIssue={jest.fn()}
        onSupportComplete={jest.fn()}
      />
    );

    expect(getByText('आसपास की मिलती-जुलती समस्याएं')).toBeTruthy();
    expect(getByText('आसपास 3 मिलती-जुलती समस्याएं मिलीं')).toBeTruthy();
    expect(getByText('जल आपूर्ति')).toBeTruthy();
    expect(getByText('रिपोर्ट किया गया')).toBeTruthy();
    expect(getByText('2 समर्थक')).toBeTruthy();
    expect(getByText('मिलता-जुलता शीर्षक')).toBeTruthy();
    expect(getByText('पहले से समर्थित')).toBeTruthy();
    expect(getByText('आपके द्वारा रिपोर्ट की गई')).toBeTruthy();
    expect(getByText('यह एक अलग समस्या है')).toBeTruthy();

    // Privacy check: individual category shows generic privacy notice and NO distance;
    // only the 2 non-individual cards show distances (12 m and 30 m)
    expect(
      getByText(
        'गोपनीयता-संरक्षित श्रेणी: इस क्षेत्र में मिलती-जुलती समस्या — नागरिक गोपनीयता की रक्षा के लिए सटीक दूरी और पता छिपाया गया है।'
      )
    ).toBeTruthy();
    expect(queryAllByText(/मीटर दूर/)).toHaveLength(2);
    expect(queryByText('Secret Name')).toBeNull();

    // Tap "I Face This Too" on eligible individual card, submit without selecting optional fields, observe Hindi error
    await fireEvent.press(getByRole('button', { name: 'मुझे भी यह समस्या है' }));
    await fireEvent.press(getByRole('button', { name: 'समर्थन दर्ज करें' }));

    expect(await findByText('आप पहले ही इस समस्या का समर्थन कर चुके हैं।')).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('submit_report', {
      p_issue_id: 'iss-indiv-1',
      p_urgency: null,
      p_people_affected: null,
    });
  });

  it('enforces UI defense-in-depth privacy masking for individual issues even if fields were present, and toggles optional chips', async () => {
    const categoriesMap = new Map<string, SimilarCategoryInfo>(
      TEST_CATEGORIES.map((c) => [c.id, c])
    );

    const sensitiveMatch: SimilarIssueMatch = {
      issue_id: 'iss-sens',
      category_id: CAT_WATER,
      title: 'Pipe leakage',
      status: 'reported',
      supporter_count: 0,
      report_count: 1,
      total_people_affected: 1,
      distance_meters: 15,
      location_name: 'House 9 Private',
      locality: 'Private Lane',
      is_title_similar: false,
      is_individual: true,
      created_at: '2026-11-29T00:00:00Z',
      already_supported: false,
      is_own_issue: false,
    };

    mockRpc.mockResolvedValueOnce({
      data: [
        {
          issue_id: 'iss-sens',
          report_id: 'rep-sens-1',
          kind: 'support',
          report_count: 2,
          supporter_count: 1,
          total_people_affected: 2,
        },
      ],
      error: null,
    });

    const { queryByText, getByRole, findByText } = await render(
      <SimilarIssuesModal
        visible
        issues={[sensitiveMatch]}
        categoriesById={categoriesMap}
        peopleAffectedOptions={[1, 5, 10]}
        onClose={jest.fn()}
        onDifferentIssue={jest.fn()}
        onSupportComplete={jest.fn()}
      />
    );

    expect(queryByText(/15 m/)).toBeNull();
    expect(queryByText('House 9 Private')).toBeNull();
    expect(queryByText('Private Lane')).toBeNull();
    expect(queryByText('No other supporters yet')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'I Face This Too' }));
    // Select Low, then tap Low again to toggle back to null
    await fireEvent.press(getByRole('button', { name: 'Low' }));
    await fireEvent.press(getByRole('button', { name: 'Low' }));
    await fireEvent.press(getByRole('button', { name: 'Confirm Support' }));

    expect(await findByText('Support Recorded')).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('submit_report', {
      p_issue_id: 'iss-sens',
      p_urgency: null,
      p_people_affected: null,
    });
  });

  it('handles loading and empty states in SimilarIssuesModal', async () => {
    const categoriesMap = new Map<string, SimilarCategoryInfo>(
      TEST_CATEGORIES.map((c) => [c.id, c])
    );

    const { getByText, rerender } = await render(
      <SimilarIssuesModal
        visible
        loading
        issues={[]}
        categoriesById={categoriesMap}
        peopleAffectedOptions={[1, 5, 10]}
        onClose={jest.fn()}
        onDifferentIssue={jest.fn()}
        onSupportComplete={jest.fn()}
      />
    );
    expect(getByText('Searching nearby issues...')).toBeTruthy();

    await rerender(
      <SimilarIssuesModal
        visible
        loading={false}
        issues={[]}
        categoriesById={categoriesMap}
        peopleAffectedOptions={[1, 5, 10]}
        onClose={jest.fn()}
        onDifferentIssue={jest.fn()}
        onSupportComplete={jest.fn()}
      />
    );
    expect(
      getByText('No matching open issues were found nearby. You can submit your report as a new issue.')
    ).toBeTruthy();
  });

  it('handles GPS-denied fallback and outside-city error on duplicate check without uploading media', async () => {
    const LocationMod = require('expo-location');
    LocationMod.getForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false });
    LocationMod.requestForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false });

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'ERR_OUTSIDE_CITY' } });

    const nav = makeNavMock();
    const { findByRole, findByText, getByPlaceholderText, getByRole, getByText } = await render(
      <AuthProvider>
        <ReportScreen navigation={nav} route={routeMock} />
      </AuthProvider>
    );

    expect(
      await findByText(
        'Location permission was denied or unavailable. Drag or tap on the map to set the pin manually.'
      )
    ).toBeTruthy();

    await fireEvent.press(await findByRole('button', { name: 'Category *' }));
    await fireEvent.press(getByText('Roads & Potholes'));
    await fireEvent.changeText(
      getByPlaceholderText('Short summary of the problem'),
      'Out of bounds check'
    );
    await fireEvent.press(getByRole('button', { name: 'Submit Report' }));

    expect(
      await findByText('The selected pin is outside every supported active city.')
    ).toBeTruthy();
    expect(mockUploadIssueMedia).not.toHaveBeenCalled();
  });
});
