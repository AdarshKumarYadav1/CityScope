import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';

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

const mockRpc = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();

let currentProfile = {
  id: 'auth-1',
  full_name: 'Officer Vikram',
  role: 'authority' as 'authority' | 'admin',
  language: 'en' as 'en' | 'hi',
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

const AUTH_PRIORITY_ROWS = [
  {
    issue_id: 'iss-low',
    city_id: 'city-1',
    category_id: 'cat-roads',
    department_id: 'dept-roads',
    assigned_to: null,
    title: 'Small curb chip',
    status: 'reported',
    severity_override: 1,
    effective_severity: 1,
    latitude: 23.25,
    longitude: 77.41,
    location_name: 'Sector C',
    locality: 'Sector C',
    rejection_reason: null,
    resolution_note: null,
    created_at: '2026-11-28T00:00:00Z',
    updated_at: '2026-11-28T00:00:00Z',
    verified_at: null,
    assigned_at: null,
    in_progress_at: null,
    resolved_at: null,
    due_at: null,
    report_count: 1,
    supporter_count: 0,
    total_people_affected: 5,
    orig_urgency: 1,
    avg_urgency: 1,
    original_description: 'Minor chip.',
    priority_score: 12.5,
    priority_level: 'low',
    is_overdue: false,
    priority_breakdown: null,
    can_verify: true,
    can_assign: true,
    can_resolve: true,
    can_reject: false,
  },
  {
    issue_id: 'iss-crit',
    city_id: 'city-1',
    category_id: 'cat-roads',
    department_id: 'dept-roads',
    assigned_to: 'auth-1',
    title: 'Collapsed bridge culvert',
    status: 'in_progress',
    severity_override: 5,
    effective_severity: 5,
    latitude: 23.23,
    longitude: 77.43,
    location_name: 'MP Nagar Main',
    locality: 'MP Nagar',
    rejection_reason: null,
    resolution_note: null,
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-27T00:00:00Z',
    verified_at: '2026-11-02T00:00:00Z',
    assigned_at: '2026-11-03T00:00:00Z',
    in_progress_at: '2026-11-04T00:00:00Z',
    resolved_at: null,
    due_at: '2026-11-10T00:00:00Z',
    report_count: 12,
    supporter_count: 11,
    total_people_affected: 100,
    orig_urgency: 3,
    avg_urgency: 3,
    original_description: 'Emergency culvert failure.',
    priority_score: 88.4,
    priority_level: 'critical',
    is_overdue: true,
    priority_breakdown: {
      urgency_severity: { score: 25, max: 25, urgency: 3, severity: 5 },
      people_affected: { score: 20, max: 20, value: 100, cap: 100 },
      community_support: { score: 14.8, max: 20, value: 11, cap: 20 },
      geographic_recurrence: { score: 4.5, max: 10, value: 1, radius_meters: 500 },
      issue_age: { score: 14.1, max: 15, days: 28, cap_days: 30 },
      overdue_deadline: { score: 10, max: 10, is_overdue: true },
    },
    can_verify: true,
    can_assign: true,
    can_resolve: true,
    can_reject: false,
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
        const resolved = Promise.resolve({ data: [currentProfile], error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          update: () => chain,
          single: () => Promise.resolve({ data: currentProfile, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
      }
      if (table === 'authority_assignments') {
        return createChain([
          {
            id: 'a-1',
            user_id: 'auth-1',
            department_id: 'dept-roads',
            city_id: 'city-1',
            can_verify: true,
            can_assign: true,
            can_resolve: true,
            can_reject: false,
            is_active: true,
            created_at: '2026-11-01T00:00:00Z',
          },
        ]);
      }
      if (table === 'cities') {
        return createChain([
          {
            id: 'city-1',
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
        ]);
      }
      if (table === 'departments') {
        return createChain([
          { id: 'dept-roads', name_en: 'Roads', name_hi: 'सड़क विभाग', created_at: '2026-11-01T00:00:00Z' },
        ]);
      }
      if (table === 'categories') {
        return createChain([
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
        ]);
      }
      if (table === 'issues') {
        return createChain([
          {
            id: 'iss-crit',
            city_id: 'city-1',
            category_id: 'cat-roads',
            title: 'Collapsed bridge culvert',
            location: { type: 'Point', coordinates: [77.43, 23.23] },
            location_name: 'MP Nagar Main',
            locality: 'MP Nagar',
            status: 'in_progress',
            severity_override: 5,
            department_id: 'dept-roads',
            assigned_to: 'auth-1',
            due_at: '2026-11-10T00:00:00Z',
            rejection_reason: null,
            resolution_note: null,
            created_by: 'cit-1',
            created_at: '2026-11-01T00:00:00Z',
            verified_at: '2026-11-02T00:00:00Z',
            resolved_at: null,
            is_demo: false,
          },
        ]);
      }
      if (table === 'reports') {
        return createChain([
          {
            id: 'r1',
            issue_id: 'iss-crit',
            user_id: 'cit-1',
            kind: 'original',
            description: 'Emergency culvert failure.',
            urgency: 3,
            people_affected: 100,
            created_at: '2026-11-01T00:00:00Z',
          },
          {
            id: 'r2',
            issue_id: 'iss-crit',
            user_id: 'cit-2',
            kind: 'support',
            description: null,
            urgency: 2,
            people_affected: 5,
            created_at: '2026-11-02T00:00:00Z',
          },
        ]);
      }
      if (table === 'settings') {
        return createChain([
          {
            key: 'priority_scoring_weights',
            value: {
              urgency_severity: 25,
              people_affected: 20,
              community_support: 20,
              issue_age: 15,
              overdue_deadline: 10,
              geographic_recurrence: 10,
            },
            description: '',
            updated_at: '2026-11-28T00:00:00Z',
          },
          {
            key: 'priority_scoring_caps',
            value: {
              people_affected: 100,
              supporters: 20,
              age_days: 30,
              recurrence_radius_meters: 500,
              recurrence_count: 5,
            },
            description: '',
            updated_at: '2026-11-28T00:00:00Z',
          },
          {
            key: 'priority_levels',
            value: { critical: 75, high: 50, medium: 30 },
            description: '',
            updated_at: '2026-11-28T00:00:00Z',
          },
        ]);
      }
      return createChain([]);
    },
  },
}));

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

describe('Phase 5 Authority Priority Work Queue & Admin Priority Analytics/Config', () => {
  beforeEach(async () => {
    cleanup();
    vi.clearAllMocks();
    window.localStorage.clear();
    await i18n.changeLanguage('en');

    currentProfile = {
      id: 'auth-1',
      full_name: 'Officer Vikram',
      role: 'authority',
      language: 'en',
      is_active: true,
    };

    mockGetSession.mockImplementation(() =>
      Promise.resolve({
        data: { session: { user: { id: currentProfile.id, email: `${currentProfile.role}@chaukas.gov` } } },
      })
    );
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'authority_list_priority_issues') {
        return { data: AUTH_PRIORITY_ROWS, error: null };
      }
      if (fn === 'admin_list_issues_with_priority') {
        return {
          data: [
            {
              issue_id: 'iss-crit',
              priority_score: 88.4,
              priority_level: 'critical',
              is_overdue: true,
              priority_breakdown: AUTH_PRIORITY_ROWS[1].priority_breakdown,
              orig_urgency: 3,
              updated_at: '2026-11-27T00:00:00Z',
            },
          ],
          error: null,
        };
      }
      if (fn === 'admin_list_accounts') {
        return { data: [], error: null };
      }
      if (fn === 'admin_update_priority_config') {
        return { data: { ok: true }, error: null };
      }
      return { data: [], error: null };
    });
  });

  it('maintains 100% English & Hindi translation key parity in admin', () => {
    expect(collectLeafKeys(en)).toEqual(collectLeafKeys(hi));
  });

  it('renders Authority Priority Dashboard, sorts issues Critical -> Low, and shows read-only breakdown', async () => {
    window.history.pushState({}, '', '/authority');
    render(<App />);

    expect(await screen.findByText('Critical Priority')).toBeInTheDocument();
    expect(screen.getByText('Overdue Issues')).toBeInTheDocument();
    expect(screen.getByText('Collapsed bridge culvert')).toBeInTheDocument();

    // Navigate to Priority Work Queue list
    fireEvent.click(screen.getAllByRole('link', { name: 'Assigned Issues' })[0]);
    const rows = await screen.findAllByRole('row');
    // Header row + Critical row comes BEFORE Low row despite being second in RPC array
    expect(rows[1]).toHaveTextContent('Collapsed bridge culvert');
    expect(rows[2]).toHaveTextContent('Small curb chip');

    // Filter to Critical only
    fireEvent.change(screen.getByLabelText('All Priorities'), { target: { value: 'critical' } });
    expect(screen.queryByText('Small curb chip')).not.toBeInTheDocument();

    // Open Authority Issue Detail and verify Priority Breakdown
    fireEvent.click(screen.getAllByRole('link', { name: 'Inspect' })[0]);
    expect(await screen.findByText('Server Priority Score Breakdown')).toBeInTheDocument();
    expect(screen.getByText('88.4 / 100 pts')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Priority scores are calculated centrally on the server and cannot be edited by municipal staff.'
      )
    ).toBeInTheDocument();
  });

  it('renders Admin Priority Analytics & validates 100-point server priority config RPC', async () => {
    currentProfile = {
      id: 'admin-1',
      full_name: 'Municipal Admin',
      role: 'admin',
      language: 'en',
      is_active: true,
    };

    window.history.pushState({}, '', '/admin/analytics');
    render(<App />);

    expect(await screen.findByText('Priority Distribution')).toBeInTheDocument();
    expect(screen.getByText('Priority Load by Department')).toBeInTheDocument();
    expect(screen.getByText('Priority Load by City')).toBeInTheDocument();
    expect(screen.getByText('Community Support Analytics')).toBeInTheDocument();
    expect(screen.getByText('Average Priority Score Trends')).toBeInTheDocument();

    // Switch to Settings and test 100-point validation & server RPC call
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await screen.findByText('Phase 5 Server Scoring Model (Total = 100)')).toBeInTheDocument();

    const urgencyInput = screen.getByLabelText('Urgency & Severity (max)');
    fireEvent.change(urgencyInput, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Scoring Model (100 pts)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Scoring factor weights must sum to exactly 100'
    );
    expect(mockRpc).not.toHaveBeenCalledWith('admin_update_priority_config', expect.anything());

    fireEvent.change(urgencyInput, { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Scoring Model (100 pts)' }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'admin_update_priority_config',
        expect.objectContaining({
          p_weights: expect.objectContaining({ urgency_severity: 25, overdue_deadline: 10 }),
        })
      );
    });
    expect(
      await screen.findByText('Priority scoring model saved & audited in Supabase.')
    ).toBeInTheDocument();

    // Verify Hindi translations render on Admin Portal controls
    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(await screen.findByText('चरण 5 सर्वर स्कोरिंग मॉडल (कुल = 100)')).toBeInTheDocument();
  });
});
