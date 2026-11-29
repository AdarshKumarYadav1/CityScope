import React from 'react';
import { act, cleanup, render, fireEvent, waitFor } from '@testing-library/react-native';
import i18n from '../i18n';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';
import { AuthProvider } from '../context/AuthContext';
import { CommunityFeedScreen } from '../screens/CommunityFeedScreen';
import { IssueDetailScreen } from '../screens/IssueDetailScreen';
import { NearbyIssuesScreen } from '../screens/NearbyIssuesScreen';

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
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  getCurrentPositionAsync: jest.fn().mockRejectedValue(new Error('Permission denied')),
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
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
    storage: {
      from: () => ({
        createSignedUrl: jest
          .fn()
          .mockResolvedValue({ data: { signedUrl: 'https://img.test/signed.jpg' }, error: null }),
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
  };
}

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('Phase 5 Citizen Portal: Community Feed, Issue Details & Enhanced Nearby', () => {
  beforeEach(async () => {
    cleanup();
    jest.clearAllMocks();
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'cit-1', email: 'asha@chaukas.in' } } },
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
                    {
                      id: 'cat-water',
                      slug: 'water-supply',
                      name_en: 'Water Supply',
                      name_hi: 'जल आपूर्ति',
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
                data: [{ id: 'dept-roads', name_en: 'Roads', name_hi: 'सड़क विभाग' }],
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
      if (table === 'settings') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  { key: 'people_affected_options', value: [1, 5, 10, 25, 50, 100] },
                ],
                error: null,
              }),
          }),
        };
      }
      return { select: () => Promise.resolve({ data: [], error: null }) };
    });
  });

  it('has 100% English & Hindi translation key parity across Phase 5 keys', () => {
    expect(collectLeafKeys(en)).toEqual(collectLeafKeys(hi));
  });

  it('loads CommunityFeedScreen with priority badges, search, pagination, and support action', async () => {
    const nav = makeNav('Community');

    mockRpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'get_community_feed') {
        const offset = Number(args.p_offset ?? 0);
        if (offset === 0) {
          return {
            data: [
              {
                issue_id: 'iss-feed-1',
                city_id: 'city-bhopal',
                category_id: 'cat-roads',
                department_id: 'dept-roads',
                title: 'Collapsed road culvert near hospital',
                description_preview: 'Blocking ambulance turn.',
                status: 'in_progress',
                created_at: '2026-11-25T00:00:00Z',
                updated_at: '2026-11-28T00:00:00Z',
                resolved_at: null,
                is_individual: false,
                locality: 'MP Nagar',
                location_name: 'Zone 1 Main Road',
                latitude: 23.23,
                longitude: 77.43,
                distance_meters: null,
                urgency: 3,
                supporter_count: 8,
                report_count: 9,
                total_people_affected: 120,
                priority_score: 84,
                priority_level: 'critical',
                priority_breakdown: null,
                thumbnail_path: 'cit-2/road.jpg',
                already_supported: false,
                is_own_issue: false,
                total_count: 2,
              },
            ],
            error: null,
          };
        }
        return {
          data: [
            {
              issue_id: 'iss-feed-2',
              city_id: 'city-bhopal',
              category_id: 'cat-water',
              department_id: null,
              title: 'Individual household line pressure drop',
              description_preview: 'Masked house issue.',
              status: 'reported',
              created_at: '2026-11-26T00:00:00Z',
              updated_at: '2026-11-26T00:00:00Z',
              resolved_at: null,
              is_individual: true,
              locality: null,
              location_name: null,
              latitude: null,
              longitude: null,
              distance_meters: null,
              urgency: 2,
              supporter_count: 0,
              report_count: 1,
              total_people_affected: 5,
              priority_score: 26,
              priority_level: 'low',
              priority_breakdown: null,
              thumbnail_path: null,
              already_supported: false,
              is_own_issue: false,
              total_count: 2,
            },
          ],
          error: null,
        };
      }
      if (fn === 'submit_report') {
        return {
          data: [
            {
              issue_id: 'iss-feed-1',
              report_id: 'rep-sup-1',
              kind: 'support',
              report_count: 10,
              supporter_count: 9,
              total_people_affected: 125,
            },
          ],
          error: null,
        };
      }
      return { data: [], error: null };
    });

    const { findByText, getByText, getAllByText, getByPlaceholderText } = await render(
      <AuthProvider>
        <CommunityFeedScreen
          navigation={nav as never}
          route={{ key: 'comm', name: 'Community' } as never}
        />
      </AuthProvider>
    );

    expect(await findByText('Collapsed road culvert near hospital')).toBeTruthy();
    expect(getByText('Community Feed')).toBeTruthy();
    expect(getByText('Share an update or report something in your neighbourhood...')).toBeTruthy();
    expect(getByText('Add Photo')).toBeTruthy();
    expect(getByText('Add Location')).toBeTruthy();
    expect(getByText('Critical · 84')).toBeTruthy();
    expect(getByText('Showing 1 of 2 issues')).toBeTruthy();

    // Collapsible Category & Status panel opens cleanly
    await fireEvent.press(getByText('Category & Status'));
    expect(getAllByText('All Categories').length).toBeGreaterThanOrEqual(1);
    expect(getAllByText('All Statuses').length).toBeGreaterThanOrEqual(1);

    // Pagination Load More loads second item with privacy banner
    await fireEvent.press(getByText('Load More Issues'));
    expect(await findByText('Individual household line pressure drop')).toBeTruthy();
    expect(
      getByText('Privacy-protected category — exact pin and reporter identity are hidden.')
    ).toBeTruthy();

    // Inline I Face This Too support action reuses submit_report RPC (first card = iss-feed-1)
    await fireEvent.press(getAllByText('I Face This Too')[0]);
    await fireEvent.press(getByText('Confirm Support'));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'submit_report',
        expect.objectContaining({ p_issue_id: 'iss-feed-1' })
      );
    });
    expect(await findByText('Already supported')).toBeTruthy();

    // Navigating to public Issue Detail route
    const viewButtons = await waitFor(() => getAllByText('View Details'));
    await fireEvent.press(viewButtons[0]);
    expect(nav.navigate).toHaveBeenCalledWith('IssueDetail', { issueId: 'iss-feed-1' });

    // Trigger search passes search query to server RPC
    const searchInput = getByPlaceholderText('Search by issue title, description, or locality...');
    await fireEvent.changeText(searchInput, 'culvert');
    const searchElements = getAllByText('Search');
    await fireEvent.press(searchElements[searchElements.length - 1]);
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'get_community_feed',
        expect.objectContaining({ p_search: 'culvert' })
      );
    });

    // Web 3-column layout renders sticky left sidebar + discovery right sidebar
    const { Platform } = require('react-native');
    const origOS = Platform.OS;
    Platform.OS = 'web';
    try {
      const webView = await render(
        <AuthProvider>
          <CommunityFeedScreen
            navigation={nav as never}
            route={{ key: 'comm-web', name: 'Community' } as never}
          />
        </AuthProvider>
      );
      expect(await webView.findByText('Community Snapshot')).toBeTruthy();
      expect(webView.getByText('Trending Categories')).toBeTruthy();
      expect(webView.getByText('Community Highlights')).toBeTruthy();
      expect(webView.getByText('Public Site')).toBeTruthy();
      expect(webView.getByText('Log Out')).toBeTruthy();
    } finally {
      Platform.OS = origOS;
    }
  });

  it('renders IssueDetailScreen with breakdown, timeline, resolution photo & safe denied fallback', async () => {
    mockRpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'get_issue_citizen_detail' && args.p_issue_id === 'iss-pub-1') {
        return {
          data: {
            issue: {
              issue_id: 'iss-pub-1',
              city_id: 'city-bhopal',
              category_id: 'cat-roads',
              department_id: 'dept-roads',
              title: 'Storm drain sinkhole repaired',
              description: 'Full lane subsided after rain.',
              status: 'resolved',
              created_at: '2026-11-10T00:00:00Z',
              updated_at: '2026-11-28T00:00:00Z',
              verified_at: '2026-11-12T00:00:00Z',
              resolved_at: '2026-11-28T00:00:00Z',
              resolution_note: 'Concreted chamber and resurfaced.',
              rejection_reason: null,
              is_individual: false,
              locality: 'Arera Colony',
              location_name: 'E-4 Sector, Bhopal',
              latitude: 23.22,
              longitude: 77.43,
              urgency: 3,
              supporter_count: 6,
              report_count: 7,
              total_people_affected: 80,
              priority_score: 68.5,
              priority_level: 'high',
              priority_breakdown: {
                urgency_severity: { score: 21, max: 25, urgency: 3, severity: 4 },
                people_affected: { score: 16, max: 20, value: 80, cap: 100 },
                community_support: { score: 11, max: 20, value: 6, cap: 20 },
                geographic_recurrence: { score: 4.5, max: 10, value: 1, radius_meters: 500 },
                issue_age: { score: 0, max: 15, days: 0, cap_days: 30 },
                overdue_deadline: { score: 0, max: 10, is_overdue: false },
              },
              already_supported: false,
              is_own_issue: false,
            },
            status_history: [
              {
                id: 'h1',
                from_status: null,
                to_status: 'reported',
                note: null,
                actor_role: 'citizen',
                created_at: '2026-11-10T00:00:00Z',
              },
              {
                id: 'h2',
                from_status: 'in_progress',
                to_status: 'resolved',
                note: 'Work inspected and cleared',
                actor_role: 'authority',
                created_at: '2026-11-28T00:00:00Z',
              },
            ],
            media: [
              {
                id: 'm1',
                purpose: 'resolution',
                media_type: 'photo',
                storage_path: 'auth-1/after.jpg',
                created_at: '2026-11-28T00:00:00Z',
              },
            ],
          },
          error: null,
        };
      }
      if (fn === 'get_issue_citizen_detail' && args.p_issue_id === 'iss-secret') {
        return { data: null, error: { message: 'ERR_FORBIDDEN' } };
      }
      return { data: null, error: null };
    });

    const { findByText, getByText, getAllByText } = await render(
      <AuthProvider>
        <IssueDetailScreen
          navigation={makeNav('IssueDetail') as never}
          route={{ key: 'det1', name: 'IssueDetail', params: { issueId: 'iss-pub-1' } } as never}
        />
      </AuthProvider>
    );

    expect(await findByText('Storm drain sinkhole repaired')).toBeTruthy();
    expect(getByText('Priority Score Breakdown')).toBeTruthy();
    expect(getAllByText('High · 69').length).toBeGreaterThanOrEqual(1);
    expect(getByText('Work inspected and cleared')).toBeTruthy();
    expect(getByText('Resolution Proof')).toBeTruthy();

    // Forbidden individual issue shows safe generic unavailable card
    const denied = await render(
      <AuthProvider>
        <IssueDetailScreen
          navigation={makeNav('IssueDetail') as never}
          route={{ key: 'det2', name: 'IssueDetail', params: { issueId: 'iss-secret' } } as never}
        />
      </AuthProvider>
    );
    expect(await denied.findByText('Issue unavailable')).toBeTruthy();
  });

  it('supports GPS-denied manual location fallback, 500m..10km radius & View/Map switch on NearbyIssuesScreen', async () => {
    const nav = makeNav('Nearby');

    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'get_nearby_issues_v2') {
        return {
          data: [
            {
              issue_id: 'iss-nb-1',
              city_id: 'city-bhopal',
              category_id: 'cat-roads',
              department_id: null,
              title: 'Streetlight dark corridor',
              description_preview: 'Lights out for 200m.',
              status: 'verified',
              created_at: '2026-11-27T00:00:00Z',
              updated_at: '2026-11-28T00:00:00Z',
              resolved_at: null,
              is_individual: false,
              latitude: 23.259,
              longitude: 77.412,
              distance_meters: 240,
              location_name: 'TT Nagar',
              locality: 'TT Nagar',
              urgency: 3,
              supporter_count: 4,
              report_count: 5,
              total_people_affected: 30,
              priority_score: 54,
              priority_level: 'high',
              thumbnail_path: null,
              already_supported: false,
              is_own_issue: false,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const { findByText, getByText } = await render(
      <AuthProvider>
        <NearbyIssuesScreen
          navigation={nav as never}
          route={{ key: 'nb', name: 'Nearby' } as never}
        />
      </AuthProvider>
    );

    expect(
      await findByText(
        'Location permission was denied or unavailable. You can continue using the portal or pick any neighborhood on the map.'
      )
    ).toBeTruthy();
    expect(await findByText('Streetlight dark corridor')).toBeTruthy();
    expect(getByText('500 m')).toBeTruthy();
    expect(getByText('10 km')).toBeTruthy();

    await fireEvent.press(getByText('10 km'));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'get_nearby_issues_v2',
        expect.objectContaining({ p_radius_meters: 10000 })
      );
    });

    await fireEvent.press(getByText('Set Location Manually'));
    expect(await findByText('Select Search Location Manually')).toBeTruthy();

    await fireEvent.press(getByText('View Details'));
    expect(nav.navigate).toHaveBeenCalledWith('IssueDetail', { issueId: 'iss-nb-1' });

    // Switch to Hindi inside act and verify Hindi strings render cleanly
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    expect(await findByText('आसपास की समस्याएं')).toBeTruthy();
    expect(getByText('मानचित्र व सूची')).toBeTruthy();
  });
});
