import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';

const mockMapInstance = {
  setView: vi.fn().mockReturnThis(),
  fitBounds: vi.fn().mockReturnThis(),
  addLayer: vi.fn().mockReturnThis(),
  removeLayer: vi.fn(),
  remove: vi.fn(),
};

const mockLayerGroupInstance = {
  addTo: vi.fn().mockReturnThis(),
  clearLayers: vi.fn(),
};

const createdCircleMarkers: Array<{ coords: unknown; handlers: Record<string, () => void> }> = [];
const createdCircles: Array<{ coords: unknown; options: unknown }> = [];
const createdHeatLayers: Array<{ latlngs: unknown[]; options: unknown; addTo: ReturnType<typeof vi.fn>; setLatLngs: ReturnType<typeof vi.fn>; redraw: ReturnType<typeof vi.fn> }> = [];

vi.mock('leaflet', () => {
  return {
    default: {
      Layer: class {},
      map: vi.fn(() => mockMapInstance),
      tileLayer: vi.fn(() => ({ addTo: vi.fn().mockReturnThis() })),
      layerGroup: vi.fn(() => ({
        addTo: mockLayerGroupInstance.addTo,
        clearLayers: mockLayerGroupInstance.clearLayers,
      })),
      circle: vi.fn((coords: unknown, options: unknown) => {
        createdCircles.push({ coords, options });
        return {
          addTo: vi.fn().mockReturnThis(),
          on: vi.fn().mockReturnThis(),
        };
      }),
      circleMarker: vi.fn((coords: unknown) => {
        const handlers: Record<string, () => void> = {};
        createdCircleMarkers.push({ coords, handlers });
        return {
          addTo: vi.fn().mockReturnThis(),
          bindPopup: vi.fn().mockReturnThis(),
          on: vi.fn((event: string, cb: () => void) => {
            handlers[event] = cb;
            return this;
          }),
        };
      }),
      latLngBounds: vi.fn((pts: unknown) => ({ pts })),
    },
  };
});

vi.mock('leaflet.heat', () => {
  class MockHeatLayer {
    latlngs: unknown[];
    options: unknown;
    addTo = vi.fn().mockReturnThis();
    setLatLngs = vi.fn((next: unknown[]) => {
      this.latlngs = next;
    });
    redraw = vi.fn();

    constructor(latlngs: unknown[], options: unknown) {
      this.latlngs = latlngs;
      this.options = options;
      createdHeatLayers.push(this);
    }
  }
  return { HeatLayer: MockHeatLayer };
});

const mockRpc = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();

const ADMIN_PROFILE = {
  id: 'admin-1',
  full_name: 'Municipal Admin',
  role: 'admin',
  language: 'en',
  is_active: true,
};

function createChain(data: unknown) {
  const resolved = Promise.resolve({ data, error: null });
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    in: () => chain,
    limit: () => chain,
    update: () => chain,
    single: () =>
      Promise.resolve({
        data: Array.isArray(data) ? data[0] ?? null : data,
        error: null,
      }),
    then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      resolved.then(onFulfilled, onRejected),
  };
  return chain;
}

const CITIES = [
  {
    id: 'city-bhopal',
    name_en: 'Bhopal',
    name_hi: 'भोपाल',
    center: { type: 'Point', coordinates: [77.4126, 23.2599] },
    bounds_south: 23.15,
    bounds_west: 77.3,
    bounds_north: 23.35,
    bounds_east: 77.55,
    is_active: true,
    created_at: '2026-11-01T00:00:00Z',
  },
  {
    id: 'city-indore',
    name_en: 'Indore',
    name_hi: 'इंदौर',
    center: { type: 'Point', coordinates: [75.8577, 22.7196] },
    bounds_south: 22.62,
    bounds_west: 75.75,
    bounds_north: 22.82,
    bounds_east: 75.95,
    is_active: true,
    created_at: '2026-11-01T00:00:00Z',
  },
];

const CATEGORIES = [
  {
    id: 'cat-roads',
    slug: 'roads-potholes',
    name_en: 'Roads & Potholes',
    name_hi: 'सड़क और गड्ढे',
    default_severity: 4,
    is_individual: false,
    default_department_id: 'dept-roads',
    sort_order: 1,
    is_active: true,
  },
  {
    id: 'cat-garbage',
    slug: 'garbage-sanitation',
    name_en: 'Garbage & Sanitation',
    name_hi: 'कचरा और स्वच्छता',
    default_severity: 3,
    is_individual: false,
    default_department_id: 'dept-roads',
    sort_order: 2,
    is_active: true,
  },
];

const ISSUES = [
  {
    id: 'iss-1',
    city_id: 'city-bhopal',
    category_id: 'cat-roads',
    title: 'Main road crater near MP Nagar Zone 1',
    location: { type: 'Point', coordinates: [77.434, 23.233] },
    location_name: 'MP Nagar Zone 1',
    locality: 'MP Nagar',
    status: 'reported',
    severity_override: 5,
    department_id: 'dept-roads',
    assigned_to: null,
    due_at: null,
    rejection_reason: null,
    resolution_note: null,
    created_by: 'cit-1',
    created_at: '2026-11-28T09:00:00Z',
    verified_at: null,
    resolved_at: null,
    is_demo: false,
  },
  {
    id: 'iss-2',
    city_id: 'city-bhopal',
    category_id: 'cat-garbage',
    title: 'Overflowing dump bin behind DB Mall',
    location: { type: 'Point', coordinates: [77.429, 23.235] },
    location_name: 'Arera Colony',
    locality: 'Arera Colony',
    status: 'verified',
    severity_override: null,
    department_id: 'dept-roads',
    assigned_to: null,
    due_at: null,
    rejection_reason: null,
    resolution_note: null,
    created_by: 'cit-2',
    created_at: '2026-11-28T10:00:00Z',
    verified_at: '2026-11-28T11:00:00Z',
    resolved_at: null,
    is_demo: false,
  },
];

const SAMPLE_HEATMAP = [
  {
    latitude: 23.233,
    longitude: 77.434,
    weight: 0.92,
    category_id: 'cat-roads',
    issue_count: 1,
    report_count: 5,
    avg_priority_score: 78.4,
    is_blurred: false,
  },
  {
    latitude: 23.235,
    longitude: 77.429,
    weight: 0.45,
    category_id: 'cat-garbage',
    issue_count: 1,
    report_count: 2,
    avg_priority_score: 34.0,
    is_blurred: false,
  },
];

const SAMPLE_HOTSPOTS = [
  {
    cluster_id: 1,
    city_id: 'city-bhopal',
    centroid_latitude: 23.2332,
    centroid_longitude: 77.4338,
    issue_count: 4,
    total_reports: 14,
    total_supporters: 10,
    total_people_affected: 85,
    dominant_category_id: 'cat-roads',
    locality: 'MP Nagar',
    avg_priority_score: 64.5,
    max_priority_score: 84.2,
    max_priority_level: 'critical',
    radius_meters: 190,
    has_individual: false,
  },
];

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    functions: { invoke: vi.fn() },
    rpc: (...args: unknown[]) => mockRpc(...args),
    storage: {
      from: () => ({
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: null }, error: null }),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const resolved = Promise.resolve({ data: [ADMIN_PROFILE], error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          update: () => chain,
          single: () => Promise.resolve({ data: ADMIN_PROFILE, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
      }
      if (table === 'cities') return createChain(CITIES);
      if (table === 'departments') {
        return createChain([
          { id: 'dept-roads', name_en: 'Roads', name_hi: 'सड़क विभाग', created_at: '2026-11-01T00:00:00Z' },
        ]);
      }
      if (table === 'categories') return createChain(CATEGORIES);
      if (table === 'issues') return createChain(ISSUES);
      if (table === 'reports') {
        return createChain([
          {
            id: 'r1',
            issue_id: 'iss-1',
            user_id: 'cit-1',
            kind: 'original',
            description: 'Large crater blocking traffic lane.',
            urgency: 5,
            people_affected: 50,
            created_at: '2026-11-28T09:00:00Z',
          },
          {
            id: 'r2',
            issue_id: 'iss-2',
            user_id: 'cit-2',
            kind: 'original',
            description: 'Overflowing bin near market entrance.',
            urgency: 3,
            people_affected: 20,
            created_at: '2026-11-28T10:00:00Z',
          },
        ]);
      }
      if (table === 'settings') {
        return createChain([
          { key: 'hotspot_cluster', value: { distance_meters: 300, min_points: 3 } },
          { key: 'map_tile_url', value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
        ]);
      }
      if (table === 'priority_scoring_weights' || table === 'priority_scoring_caps') {
        return createChain([]);
      }
      return createChain([]);
    },
  },
}));

function installDefaultRpcMock() {
  mockRpc.mockImplementation((fn: string, params?: Record<string, unknown>) => {
    if (fn === 'get_heatmap') {
      const cat = params?.p_category_id;
      const city = params?.p_city_id;
      if (city === 'city-indore') return Promise.resolve({ data: [], error: null });
      const filtered = cat ? SAMPLE_HEATMAP.filter((p) => p.category_id === cat) : SAMPLE_HEATMAP;
      return Promise.resolve({ data: filtered, error: null });
    }
    if (fn === 'get_hotspots') {
      const cat = params?.p_category_id;
      const city = params?.p_city_id;
      if (city === 'city-indore') return Promise.resolve({ data: [], error: null });
      const filtered =
        cat && cat !== 'cat-roads' ? [] : SAMPLE_HOTSPOTS;
      return Promise.resolve({ data: filtered, error: null });
    }
    if (fn === 'get_admin_issue_priority_scores') {
      return Promise.resolve({
        data: [
          {
            issue_id: 'iss-1',
            priority_score: 78.4,
            priority_level: 'high',
            is_overdue: false,
            priority_breakdown: null,
          },
          {
            issue_id: 'iss-2',
            priority_score: 34.0,
            priority_level: 'low',
            is_overdue: false,
            priority_breakdown: null,
          },
        ],
        error: null,
      });
    }
    return Promise.resolve({ data: [], error: null });
  });
}

describe('Phase 6: Category-Wise Heatmap & Geographic Hotspot Detection', () => {
  beforeEach(async () => {
    cleanup();
    vi.clearAllMocks();
    createdCircleMarkers.length = 0;
    createdCircles.length = 0;
    createdHeatLayers.length = 0;
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'admin-1', email: 'admin@cityscope.gov' } } },
    });
    mockOnAuthStateChange.mockImplementation(() => ({
      data: { subscription: { unsubscribe: vi.fn() } },
    }));
    installDefaultRpcMock();
  });

  it('loads heatmap & hotspot RPCs, renders Leaflet HeatLayer & DBSCAN circles, and handles category/city/status filtering', async () => {
    window.history.pushState({}, '', '/admin/map');
    render(<App />);

    expect(await screen.findByText('Live Map & Spatial Intelligence')).toBeInTheDocument();

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('get_heatmap', {
        p_city_id: null,
        p_category_id: null,
        p_statuses: ['reported', 'verified', 'assigned', 'in_progress'],
      });
      expect(mockRpc).toHaveBeenCalledWith('get_hotspots', {
        p_city_id: null,
        p_category_id: null,
        p_statuses: ['reported', 'verified', 'assigned', 'in_progress'],
      });
    });

    await waitFor(() => {
      expect(screen.getByText('2 heatmap points')).toBeInTheDocument();
      expect(screen.getByText(/1 hotspots/)).toBeInTheDocument();
      expect(createdHeatLayers.length).toBeGreaterThan(0);
      expect(createdCircles.length).toBeGreaterThanOrEqual(1);
    });

    // HeatLayer receives weighted coordinates from database
    const latestHeat = createdHeatLayers[createdHeatLayers.length - 1];
    expect(latestHeat.latlngs).toEqual([
      [23.233, 77.434, 0.92],
      [23.235, 77.429, 0.45],
    ]);

    // Filter by Category -> updates RPC calls and drops unrelated points
    fireEvent.change(screen.getByLabelText('All Categories'), {
      target: { value: 'cat-garbage' },
    });

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('get_heatmap', {
        p_city_id: 'city-bhopal',
        p_category_id: 'cat-garbage',
        p_statuses: ['reported', 'verified', 'assigned', 'in_progress'],
      });
      expect(screen.getByText('1 heatmap points')).toBeInTheDocument();
      expect(screen.getByText(/0 hotspots/)).toBeInTheDocument();
    });

    // Clear filters restores full unfiltered open state
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('2 heatmap points')).toBeInTheDocument();
      expect(screen.getByText(/1 hotspots/)).toBeInTheDocument();
    });

    // Filter by Status -> Resolved updates p_statuses
    fireEvent.change(screen.getByLabelText('All Statuses'), {
      target: { value: 'resolved' },
    });
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('get_heatmap', {
        p_city_id: 'city-bhopal',
        p_category_id: null,
        p_statuses: ['resolved'],
      });
    });

    // Filter by City -> Indore shows empty state cleanly
    const citySelectors = screen.getAllByLabelText('Active City');
    fireEvent.change(citySelectors[citySelectors.length - 1], {
      target: { value: 'city-indore' },
    });
    await waitFor(() => {
      expect(screen.getByText('No matching spatial data')).toBeInTheDocument();
      expect(
        screen.getByText('No clusters meet the current hotspot threshold (3+ issues within 300m).')
      ).toBeInTheDocument();
    });
  });

  it('switches modes cleanly (Heatmap / Hotspots / Both / Pins Only) and toggles Issue Pins overlay', async () => {
    window.history.pushState({}, '', '/admin/map');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('2 heatmap points')).toBeInTheDocument();
    });

    // Switch to Heatmap only -> clears hotspots layer while keeping heatmap active
    fireEvent.click(screen.getByRole('button', { name: 'Heatmap' }));
    await waitFor(() => {
      expect(mockLayerGroupInstance.clearLayers).toHaveBeenCalled();
      expect(screen.queryByText('Detected Hotspots (1)')).not.toBeInTheDocument();
      expect(screen.getByText('Low intensity')).toBeInTheDocument();
    });

    // Switch to Hotspots only -> removes HeatLayer from Leaflet map and restores hotspot zone UI
    fireEvent.click(screen.getByRole('button', { name: 'Hotspots' }));
    await waitFor(() => {
      expect(mockMapInstance.removeLayer).toHaveBeenCalled();
      expect(screen.getByText('Detected Hotspots (1)')).toBeInTheDocument();
      expect(screen.queryByText('Low intensity')).not.toBeInTheDocument();
    });

    // Enable Issue Pins overlay on top of Hotspots
    fireEvent.click(screen.getByRole('button', { name: 'Issue Pins' }));
    await waitFor(() => {
      expect(screen.getByText(/2 mapped issues/)).toBeInTheDocument();
    });

    // Switch to Pins Only
    fireEvent.click(screen.getByRole('button', { name: 'Pins Only' }));
    await waitFor(() => {
      expect(screen.getByText('2 mapped issues')).toBeInTheDocument();
      expect(screen.queryByText('Detected Hotspots (1)')).not.toBeInTheDocument();
    });
  });

  it('opens Hotspot Inspector side panel, lists matching cluster issues, opens IssueDetailDrawer, and pre-filters Issue Management via deep link', async () => {
    window.history.pushState({}, '', '/admin/map');
    render(<App />);

    // Wait for Detected Hotspots card and select it
    const hotspotBtn = await screen.findByRole('button', { name: /MP Nagar.*4 Issues in Hotspot/i });
    fireEvent.click(hotspotBtn);

    expect(await screen.findByText('Hotspot Cluster #1')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument(); // total_reports
    expect(screen.getByText('10')).toBeInTheDocument(); // total_supporters
    expect(screen.getByText('85')).toBeInTheDocument(); // total_people_affected
    expect(screen.getByText('190 m')).toBeInTheDocument(); // radius_meters

    // Matching issue in cluster opens IssueDetailDrawer
    const matchBtn = await screen.findByRole('button', { name: /Main road crater near MP Nagar Zone 1/i });
    fireEvent.click(matchBtn);
    expect(await screen.findByText('Large crater blocking traffic lane.')).toBeInTheDocument();

    // Navigate via Open in Issue Management link to /admin/issues with pre-applied filters
    const deepLink = screen.getByRole('link', { name: 'Open in Issue Management' });
    expect(deepLink).toHaveAttribute(
      'href',
      '/admin/issues?category=cat-roads&locality=MP+Nagar'
    );
    fireEvent.click(deepLink);

    expect(
      await screen.findByRole('heading', { name: 'Issue Management', level: 2 })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect((screen.getByLabelText('All Categories') as HTMLSelectElement).value).toBe('cat-roads');
      expect((screen.getByLabelText('All Localities') as HTMLSelectElement).value).toBe('MP Nagar');
    });
  });

  it('shows loading state while fetching, error + retry recovery, and graceful missing-RPC fallback', async () => {
    const heatResolvers: Array<(v: unknown) => void> = [];
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_heatmap') {
        return new Promise((resolve) => {
          heatResolvers.push(resolve);
        });
      }
      if (fn === 'get_hotspots') {
        return Promise.resolve({ data: SAMPLE_HOTSPOTS, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });

    window.history.pushState({}, '', '/admin/map');
    render(<App />);

    // Loading indicator is displayed while RPC is in-flight
    expect(await screen.findByText('Computing heatmap & spatial clusters...')).toBeInTheDocument();

    // Resolve all pending in-flight heatmap RPC calls with error to test ErrorBanner + Retry
    await waitFor(() => expect(heatResolvers.length).toBeGreaterThan(0));
    for (const r of heatResolvers) {
      r({ data: null, error: { message: 'Spatial timeout error' } });
    }
    expect(await screen.findByText('Spatial timeout error')).toBeInTheDocument();

    // Switch back to working RPC and click Retry
    installDefaultRpcMock();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.queryByText('Spatial timeout error')).not.toBeInTheDocument();
      expect(screen.getByText('2 heatmap points')).toBeInTheDocument();
    });

    // Simulate missing Phase 6 RPC (PGRST202) -> shows missing-RPC fallback banner and falls back to markers
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_heatmap' || fn === 'get_hotspots') {
        return Promise.resolve({
          data: null,
          error: {
            code: 'PGRST202',
            message: 'Could not find the function public.get_heatmap in the schema cache',
          },
        });
      }
      return Promise.resolve({ data: [], error: null });
    });

    fireEvent.change(screen.getByLabelText('All Statuses'), {
      target: { value: 'all' },
    });

    expect(
      await screen.findByText(
        'Phase 6 spatial RPCs (get_heatmap / get_hotspots) are missing in Supabase. Push migration 00015 to activate live heatmap and hotspot layers.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('2 mapped issues')).toBeInTheDocument();
  });
});
