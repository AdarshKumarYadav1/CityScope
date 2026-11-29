import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';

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

const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockRpc = vi.fn();
const mockInvokeFn = vi.fn();

let activeProfile: {
  id: string;
  full_name: string;
  role: 'citizen' | 'admin' | 'authority';
  language: 'en' | 'hi';
  phone?: string | null;
  is_active?: boolean;
} = {
  id: 'auth-user-1',
  full_name: 'Officer Priya',
  role: 'authority',
  language: 'en',
  phone: '+91 9800000001',
  is_active: true,
};

let activeAssignments = [
  {
    id: 'assign-1',
    user_id: 'auth-user-1',
    department_id: 'dept-roads',
    city_id: 'city-bhopal',
    can_verify: true,
    can_assign: true,
    can_resolve: true,
    can_reject: false,
    is_active: true,
    created_at: '2026-11-28T00:00:00Z',
  },
];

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

const MOCK_CAT = {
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

const MOCK_SCOPED_ISSUE = {
  issue_id: 'iss-scoped-1',
  city_id: 'city-bhopal',
  category_id: 'cat-roads',
  department_id: 'dept-roads',
  assigned_to: 'auth-user-1',
  title: 'Sinkhole near Arera Colony',
  status: 'reported',
  severity_override: null,
  location: { type: 'Point', coordinates: [77.43, 23.22] },
  location_name: 'Arera Colony E-4, Bhopal',
  locality: 'Arera Colony',
  rejection_reason: null,
  resolution_note: null,
  created_at: '2026-11-20T00:00:00Z',
  verified_at: null,
  assigned_at: null,
  in_progress_at: null,
  resolved_at: null,
  due_at: null,
  report_count: 3,
  supporter_count: 2,
  total_people_affected: 40,
  avg_urgency: 3,
  original_description: 'Heavy road depression blocking traffic.',
};

function createChain(data: unknown) {
  const resolved = Promise.resolve({ data, error: null });
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    in: () => chain,
    limit: () => chain,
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
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvokeFn(...args),
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
    storage: {
      from: () => ({
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'https://img.test/a.jpg' }, error: null }),
        upload: vi.fn().mockResolvedValue({ error: null }),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const list = [activeProfile];
        const resolved = Promise.resolve({ data: list, error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          single: () => Promise.resolve({ data: activeProfile, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
      }
      if (table === 'authority_assignments') {
        return createChain(activeAssignments);
      }
      if (table === 'cities') return createChain([MOCK_CITY]);
      if (table === 'departments') return createChain([MOCK_DEPT]);
      if (table === 'categories') return createChain([MOCK_CAT]);
      if (table === 'settings') {
        return createChain([
          {
            key: 'map_tile_url',
            value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            description: 'Tile URL',
            updated_at: '2026-11-28T00:00:00Z',
          },
        ]);
      }
      if (table === 'issues') {
        return createChain([
          {
            id: MOCK_SCOPED_ISSUE.issue_id,
            city_id: 'city-bhopal',
            category_id: 'cat-roads',
            title: MOCK_SCOPED_ISSUE.title,
            location: MOCK_SCOPED_ISSUE.location,
            location_name: MOCK_SCOPED_ISSUE.location_name,
            locality: MOCK_SCOPED_ISSUE.locality,
            status: 'reported',
            severity_override: null,
            department_id: 'dept-roads',
            assigned_to: 'auth-user-1',
            rejection_reason: null,
            resolution_note: null,
            created_by: 'cit-1',
            created_at: MOCK_SCOPED_ISSUE.created_at,
            verified_at: null,
            resolved_at: null,
            is_demo: false,
          },
        ]);
      }
      if (table === 'reports') return createChain([]);
      if (table === 'media') return createChain([]);
      if (table === 'status_history') return createChain([]);
      if (table === 'notifications') return createChain([]);
      if (table === 'audit_logs') {
        return createChain([
          {
            id: 'log-1',
            actor_id: 'admin-1',
            actor_role: 'admin',
            action: 'authority_assignment_upserted',
            target_type: 'authority_assignments',
            target_id: 'auth-user-1',
            metadata: {},
            created_at: '2026-11-28T00:00:00Z',
          },
        ]);
      }
      return createChain([]);
    },
  },
}));

describe('Three-Portal RBAC, Municipal Authority Portal & Admin Accounts', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    await i18n.changeLanguage('en');

    activeProfile = {
      id: 'auth-user-1',
      full_name: 'Officer Priya',
      role: 'authority',
      language: 'en',
      phone: '+91 9800000001',
      is_active: true,
    };
    activeAssignments = [
      {
        id: 'assign-1',
        user_id: 'auth-user-1',
        department_id: 'dept-roads',
        city_id: 'city-bhopal',
        can_verify: true,
        can_assign: true,
        can_resolve: true,
        can_reject: false,
        is_active: true,
        created_at: '2026-11-28T00:00:00Z',
      },
    ];

    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSignOut.mockResolvedValue({ error: null });

    mockRpc.mockImplementation(async (fnName: string) => {
      if (fnName === 'authority_list_issues') {
        return { data: [MOCK_SCOPED_ISSUE], error: null };
      }
      if (fnName === 'authority_get_issue_reports') {
        return {
          data: [
            {
              report_id: 'rep-anon-1',
              issue_id: MOCK_SCOPED_ISSUE.issue_id,
              kind: 'original',
              description: 'Road caved in outside school gate.',
              urgency: 3,
              people_affected: 40,
              created_at: '2026-11-20T00:00:00Z',
            },
          ],
          error: null,
        };
      }
      if (fnName === 'admin_list_accounts') {
        return {
          data: [
            {
              id: 'auth-user-1',
              email: 'priya@cityscope.gov',
              full_name: 'Officer Priya',
              role: 'authority',
              phone: '+91 9800000001',
              language: 'en',
              is_active: true,
              created_at: '2026-11-28T00:00:00Z',
              report_count: 0,
            },
            {
              id: 'cit-99',
              email: 'resident@citizen.in',
              full_name: 'Rohan Citizen',
              role: 'citizen',
              phone: '+91 9811111111',
              language: 'en',
              is_active: true,
              created_at: '2026-11-27T00:00:00Z',
              report_count: 4,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'transition_issue_status') {
        return { data: null, error: null };
      }
      if (fnName === 'admin_update_account') {
        return { data: null, error: null };
      }
      return { data: null, error: null };
    });
  });

  it('rejects citizen login and deactivated login on /authority/login', async () => {
    window.history.pushState({}, '', '/authority/login');
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'cit-1', email: 'citizen@test.com' },
        session: { user: { id: 'cit-1', email: 'citizen@test.com' } },
      },
      error: null,
    });
    activeProfile = { id: 'cit-1', full_name: 'Cit', role: 'citizen', language: 'en', is_active: true };

    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'citizen@test.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account is not authorized for the Municipal Authority portal.'
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);

    // Also block deactivated accounts
    activeProfile = { id: 'auth-user-1', full_name: 'Disabled Officer', role: 'authority', language: 'en', is_active: false };
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account has been deactivated by an administrator.'
    );
  });

  it('rejects authority user with zero active assignments on /authority/login', async () => {
    window.history.pushState({}, '', '/authority/login');
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'auth-user-1', email: 'priya@cityscope.gov' },
        session: { user: { id: 'auth-user-1', email: 'priya@cityscope.gov' } },
      },
      error: null,
    });
    activeAssignments = [];

    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'priya@cityscope.gov' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This authority account has no active department or city assignments yet.'
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('enforces strict role separation: prevents authority from opening /admin and prevents admin from entering /authority', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'auth-user-1', email: 'priya@cityscope.gov' } } },
    });

    // Authority trying to access /admin -> redirected to /authority workspace
    window.history.pushState({}, '', '/admin');
    render(<App />);
    expect(await screen.findByText('Welcome, Officer Priya')).toBeInTheDocument();
    expect(screen.queryByText('Operational Triage Queue')).not.toBeInTheDocument();

    cleanup();

    // Admin trying to access /authority -> blocked from authority workspace and returned to admin
    activeProfile = { id: 'admin-1', full_name: 'Super Admin', role: 'admin', language: 'en', is_active: true };
    window.history.pushState({}, '', '/authority');
    render(<App />);
    expect(await screen.findByText('Operational Triage Queue')).toBeInTheDocument();
    expect(screen.queryByText('My Scope & Profile')).not.toBeInTheDocument();
  });

  it('loads Authority Dashboard, anonymized Issue Detail, and runs transition_issue_status RPC', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'auth-user-1', email: 'priya@cityscope.gov' } } },
    });
    window.history.pushState({}, '', '/authority/issues/iss-scoped-1');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sinkhole near Arera Colony' })).toBeInTheDocument();
    expect(await screen.findByText('Road caved in outside school gate.')).toBeInTheDocument();
    expect(screen.getByText('Citizen reporter (identity hidden)')).toBeInTheDocument();

    // can_reject is false on MOCK assignment, so Reject button is hidden while Verify is available
    expect(screen.queryByRole('button', { name: 'Reject Issue' })).not.toBeInTheDocument();
    const verifyBtn = screen.getByRole('button', { name: 'Verify Issue' });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('transition_issue_status', {
        p_issue_id: 'iss-scoped-1',
        p_action: 'verify',
        p_note: null,
        p_department_id: null,
        p_assigned_to: null,
        p_due_at: null,
        p_resolution_storage_path: null,
      });
    });
  });

  it('renders Authority Profile scope & permissions cleanly', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'auth-user-1', email: 'priya@cityscope.gov' } } },
    });
    window.history.pushState({}, '', '/authority/profile');

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Authority Profile & Assigned Scope' })).toBeInTheDocument();
    expect(await screen.findByText('Roads')).toBeInTheDocument();
    expect(screen.getByText('✓ Verify Issues')).toBeInTheDocument();
    expect(screen.getByText('✓ Resolve with Proof')).toBeInTheDocument();
  });

  it('renders Admin Accounts page with Citizens toggle, Authorities list, and enables workflow RPCs', async () => {
    activeProfile = { id: 'admin-1', full_name: 'Super Admin', role: 'admin', language: 'en', is_active: true };
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'admin-1', email: 'admin@cityscope.gov' } } },
    });
    window.history.pushState({}, '', '/admin/accounts');

    render(<App />);
    expect(await screen.findByText('Officer Priya')).toBeInTheDocument();
    expect(screen.getByText('priya@cityscope.gov')).toBeInTheDocument();

    // Switch to Citizens tab and deactivate citizen account
    fireEvent.click(screen.getByRole('button', { name: 'Citizens' }));
    expect(await screen.findByText('Rohan Citizen')).toBeInTheDocument();
    expect(screen.getByText('4 reports')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('admin_update_account', {
        p_target_user_id: 'cit-99',
        p_role: null,
        p_is_active: false,
        p_full_name: null,
        p_phone: null,
      });
    });
  });

  it('exposes Citizen Portal (/portal), Authority Login, and Admin Login entry points on LandingPage', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    const portalLinks = await screen.findAllByRole('link', { name: 'Citizen Web Portal' });
    expect(portalLinks[0]).toHaveAttribute('href', '/portal');
    expect(screen.getByRole('link', { name: 'Report an Issue' })).toHaveAttribute('href', '/portal/report');
    expect(screen.getByRole('link', { name: 'Explore Nearby Issues' })).toHaveAttribute('href', '/portal/nearby');
    expect(screen.getByRole('link', { name: 'Authority Sign In' })).toHaveAttribute('href', '/authority/login');
  });

  it('supports password toggle and hackathon demo login on /authority/login', async () => {
    window.history.pushState({}, '', '/authority/login');
    render(<App />);

    const pwInput = await screen.findByLabelText('Password');
    expect(pwInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Demo Login (Hackathon)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo credentials are not configured.');

    vi.stubEnv('VITE_DEMO_AUTHORITY_EMAIL', 'officer-demo@chaukascitizen.gov');
    vi.stubEnv('VITE_DEMO_AUTHORITY_PASSWORD', 'officer-pass');
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'auth-user-1', email: 'officer-demo@chaukascitizen.gov' },
        session: { user: { id: 'auth-user-1', email: 'officer-demo@chaukascitizen.gov' } },
      },
      error: null,
    });

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Demo Login (Hackathon)' }));
      expect(await screen.findByText('Welcome, Officer Priya')).toBeInTheDocument();
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'officer-demo@chaukascitizen.gov',
        password: 'officer-pass',
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
