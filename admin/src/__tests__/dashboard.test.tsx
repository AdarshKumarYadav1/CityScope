import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../i18n';
import { parsePostgisPoint } from '../lib/geo';
import { BeforeAfterSlider } from '../components/resolved/BeforeAfterSlider';
import App from '../App';

// Mock Leaflet so jsdom tests do not require real browser layout/canvas measurements
vi.mock('leaflet', () => {
  const noopLayer = {
    addTo: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(),
    bindPopup: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
  };
  const noopMap = {
    setView: vi.fn().mockReturnThis(),
    fitBounds: vi.fn().mockReturnThis(),
    removeLayer: vi.fn(),
    remove: vi.fn(),
  };
  return {
    default: {
      map: vi.fn(() => noopMap),
      tileLayer: vi.fn(() => noopLayer),
      layerGroup: vi.fn(() => noopLayer),
      circleMarker: vi.fn(() => noopLayer),
    },
  };
});

const mockUpdateIssuesEq = vi.fn();
const mockUpdateSettingsEq = vi.fn();
const mockUpdateNotifEq = vi.fn();
const mockCreateSignedUrl = vi.fn();

const MOCK_CITY = {
  id: 'city-bhopal',
  name_en: 'Bhopal',
  name_hi: 'भोपाल',
  center: { type: 'Point', coordinates: [77.4126, 23.2599] },
  bounds_south: 23.15,
  bounds_west: 77.3,
  bounds_north: 23.35,
  bounds_east: 77.55,
  is_active: true,
  created_at: '2026-11-28T00:00:00Z',
};

const MOCK_DEPT = {
  id: 'dept-roads',
  name_en: 'Roads',
  name_hi: 'सड़क विभाग',
  created_at: '2026-11-28T00:00:00Z',
};

const MOCK_CATEGORY = {
  id: 'cat-roads',
  slug: 'roads-potholes',
  name_en: 'Roads & Potholes',
  name_hi: 'सड़क और गड्ढे',
  default_severity: 3,
  is_individual: false,
  default_department_id: 'dept-roads',
  sort_order: 1,
  is_active: true,
};

const MOCK_ISSUE = {
  id: 'issue-11111111-1111-1111-1111-111111111111',
  city_id: 'city-bhopal',
  category_id: 'cat-roads',
  title: 'Large pothole at MP Nagar Zone 1',
  location: { type: 'Point', coordinates: [77.43456, 23.23456] },
  location_name: 'Zone 1 Main Road, MP Nagar, Bhopal',
  locality: 'MP Nagar',
  status: 'reported',
  severity_override: null,
  department_id: null,
  rejection_reason: null,
  resolution_note: null,
  created_by: 'cit-1',
  created_at: '2026-11-28T10:00:00Z',
  verified_at: null,
  resolved_at: null,
  is_demo: false,
};

const MOCK_REPORTS = [
  {
    id: 'rep-1',
    issue_id: MOCK_ISSUE.id,
    user_id: 'cit-1',
    kind: 'original',
    description: 'Deep crater near the main traffic signal.',
    urgency: 3,
    people_affected: 25,
    created_at: '2026-11-28T10:00:00Z',
  },
  {
    id: 'rep-2',
    issue_id: MOCK_ISSUE.id,
    user_id: 'cit-2',
    kind: 'support',
    description: null,
    urgency: 2,
    people_affected: 10,
    created_at: '2026-11-28T12:00:00Z',
  },
];

const MOCK_SETTINGS = [
  {
    key: 'priority_weights',
    value: { reports: 0.35, people_affected: 0.3, severity: 0.2, time_pending: 0.1, urgency: 0.05 },
    description: 'Weights',
    updated_at: '2026-11-28T00:00:00Z',
  },
  {
    key: 'priority_caps',
    value: { reports: 20, people_affected: 100, days_pending: 30 },
    description: 'Caps',
    updated_at: '2026-11-28T00:00:00Z',
  },
  {
    key: 'priority_levels',
    value: { critical: 75, high: 50, medium: 25 },
    description: 'Levels',
    updated_at: '2026-11-28T00:00:00Z',
  },
  {
    key: 'map_tile_url',
    value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    description: 'Tile URL',
    updated_at: '2026-11-28T00:00:00Z',
  },
];

function createQueryChain(data: unknown) {
  const resolved = Promise.resolve({ data, error: null });
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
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

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () =>
        Promise.resolve({
          data: {
            session: { user: { id: 'admin-1', email: 'admin@cityscope.gov' } },
          },
        }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    storage: {
      from: () => ({
        createSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          ...createQueryChain([
            { id: 'admin-1', full_name: 'Municipal Admin', role: 'admin', language: 'en' },
            { id: 'cit-1', full_name: 'Citizen One', role: 'citizen', language: 'en' },
          ]),
          update: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
        };
      }
      if (table === 'cities') return createQueryChain([MOCK_CITY]);
      if (table === 'departments') return createQueryChain([MOCK_DEPT]);
      if (table === 'categories') return createQueryChain([MOCK_CATEGORY]);
      if (table === 'settings') {
        return {
          ...createQueryChain(MOCK_SETTINGS),
          update: (values: unknown) => ({
            eq: (...args: unknown[]) => mockUpdateSettingsEq(values, ...args),
          }),
        };
      }
      if (table === 'issues') {
        return {
          ...createQueryChain([MOCK_ISSUE]),
          update: (values: unknown) => ({
            eq: (...args: unknown[]) => mockUpdateIssuesEq(values, ...args),
          }),
        };
      }
      if (table === 'reports') return createQueryChain(MOCK_REPORTS);
      if (table === 'media') {
        return createQueryChain([
          {
            id: 'med-1',
            issue_id: MOCK_ISSUE.id,
            report_id: 'rep-1',
            uploaded_by: 'cit-1',
            purpose: 'report',
            media_type: 'photo',
            storage_path: 'cit-1/pothole.jpg',
            created_at: '2026-11-28T10:00:00Z',
          },
        ]);
      }
      if (table === 'status_history') {
        return createQueryChain([
          {
            id: 'hist-1',
            issue_id: MOCK_ISSUE.id,
            from_status: null,
            to_status: 'reported',
            changed_by: 'cit-1',
            note: null,
            created_at: '2026-11-28T10:00:00Z',
          },
        ]);
      }
      if (table === 'notifications') {
        return {
          ...createQueryChain([]),
          update: (values: unknown) => ({
            eq: (...args: unknown[]) => mockUpdateNotifEq(values, ...args),
          }),
        };
      }
      return createQueryChain([]);
    },
  },
}));

describe('CityScope Admin Dashboard Suite', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.history.pushState({}, '', '/admin');
    await i18n.changeLanguage('en');
    mockUpdateIssuesEq.mockResolvedValue({ error: null });
    mockUpdateSettingsEq.mockResolvedValue({ error: null });
    mockUpdateNotifEq.mockResolvedValue({ error: null });
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://signed.example/pothole.jpg' },
      error: null,
    });
  });

  it('parses GeoJSON, WKT, and EWKB hex PostGIS points accurately', () => {
    expect(parsePostgisPoint({ type: 'Point', coordinates: [77.4126, 23.2599] })).toEqual({
      latitude: 23.2599,
      longitude: 77.4126,
    });

    expect(parsePostgisPoint('SRID=4326;POINT(77.43456 23.23456)')).toEqual({
      latitude: 23.23456,
      longitude: 77.43456,
    });

    // Little-endian EWKB Point with SRID 4326: lon=77.4126, lat=23.2599
    const buf = new ArrayBuffer(25);
    const view = new DataView(buf);
    view.setUint8(0, 1);
    view.setUint32(1, 0x20000001, true);
    view.setUint32(5, 4326, true);
    view.setFloat64(9, 77.4126, true);
    view.setFloat64(17, 23.2599, true);
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const parsedHex = parsePostgisPoint(hex);
    expect(parsedHex?.latitude).toBeCloseTo(23.2599, 5);
    expect(parsedHex?.longitude).toBeCloseTo(77.4126, 5);

    expect(parsePostgisPoint(null)).toBeNull();
  });

  it('renders Overview KPIs, priority queue, and opens IssueDetailDrawer with department update', async () => {
    render(<App />);

    expect(await screen.findByText('Welcome, Municipal Admin')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Issue Distribution' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Status Overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Priority & Operational Insights' })).toBeInTheDocument();
    const matches = await screen.findAllByText('Large pothole at MP Nagar Zone 1');
    expect(matches.length).toBeGreaterThanOrEqual(1);

    // Open Issue Detail Drawer
    fireEvent.click(screen.getByRole('button', { name: 'Inspect' }));

    expect(await screen.findByText('Deep crater near the main traffic signal.')).toBeInTheDocument();
    expect(screen.getByText('23.23456, 77.43456')).toBeInTheDocument();
    expect(screen.getAllByText('35').length).toBeGreaterThanOrEqual(2); // table + drawer impact card

    // Guarded workflow button must remain disabled
    const verifyBtn = screen.getByRole('button', { name: 'Verify Issue' });
    expect(verifyBtn).toBeDisabled();

    // Assign department using real Supabase update
    const deptSelect = screen.getByLabelText('Assign Department');
    fireEvent.change(deptSelect, { target: { value: 'dept-roads' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Department' }));

    await waitFor(() => {
      expect(mockUpdateIssuesEq).toHaveBeenCalledWith(
        { department_id: 'dept-roads' },
        'id',
        MOCK_ISSUE.id
      );
    });
    expect(await screen.findByText('Issue updated in Supabase.')).toBeInTheDocument();
  });

  it('validates priority weights sum = 1.00 on SettingsPage before saving', async () => {
    window.history.pushState({}, '', '/admin/settings');
    render(<App />);

    expect(await screen.findByText('Priority Weights')).toBeInTheDocument();

    const reportsWeight = screen.getByLabelText('Reports Weight');
    fireEvent.change(reportsWeight, { target: { value: '0.8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Priority weights must sum to exactly 1.00'
    );
    expect(mockUpdateSettingsEq).not.toHaveBeenCalled();

    // Restore valid weight 0.35 and save
    fireEvent.change(reportsWeight, { target: { value: '0.35' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(mockUpdateSettingsEq).toHaveBeenCalled();
    });
    expect(await screen.findByText('Settings saved to Supabase.')).toBeInTheDocument();
  });

  it('renders accessible BeforeAfterSlider with adjustable comparison position', () => {
    render(
      <MemoryRouter>
        <BeforeAfterSlider
          beforeUrl="https://example.com/before.jpg"
          afterUrl="https://example.com/after.jpg"
          title="Road Repair"
        />
      </MemoryRouter>
    );

    const slider = screen.getByRole('slider', {
      name: 'Compare before and after resolution photographs',
    });
    expect(slider).toHaveValue('50');
    fireEvent.change(slider, { target: { value: '75' } });
    expect(slider).toHaveValue('75');
  });

  it('switches localized category and navigation text cleanly between English and Hindi', async () => {
    render(<App />);
    expect(await screen.findByText('Operational Triage Queue')).toBeInTheDocument();
    expect((await screen.findAllByText('Roads & Potholes')).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(await screen.findByText('प्राथमिकता और संचालन कतार')).toBeInTheDocument();
    expect((await screen.findAllByText('सड़क और गड्ढे')).length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.lang).toBe('hi');
  });
});
