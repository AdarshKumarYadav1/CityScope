import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import i18n from '../i18n';
import type { IssueStatus } from '../types/database';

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
      Layer: class {},
      map: vi.fn(() => noopMap),
      tileLayer: vi.fn(() => noopLayer),
      layerGroup: vi.fn(() => noopLayer),
      circle: vi.fn(() => noopLayer),
      circleMarker: vi.fn(() => noopLayer),
      latLngBounds: vi.fn((pts: unknown) => ({ pts, isValid: () => true })),
    },
  };
});

vi.mock('leaflet.heat', () => ({
  HeatLayer: class {
    addTo = vi.fn().mockReturnThis();
    setLatLngs = vi.fn();
  },
}));

const mockRpc = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockUpload = vi.fn();

const ADMIN_USER = {
  id: 'e2e-admin-1',
  full_name: 'City Administrator',
  role: 'admin' as const,
  language: 'en' as const,
  is_active: true,
};

const AUTH_USER = {
  id: 'e2e-auth-1',
  full_name: 'Roads Officer Kabir',
  role: 'authority' as const,
  language: 'en' as const,
  is_active: true,
};

const CITIZEN_USER = {
  id: 'e2e-cit-1',
  full_name: 'Neha Citizen',
  role: 'citizen' as const,
  language: 'en' as const,
  is_active: true,
};

let activeUser: typeof ADMIN_USER | typeof AUTH_USER | typeof CITIZEN_USER = ADMIN_USER;

// Shared mutable stateful store simulating live Supabase PostgreSQL rows across Admin & Authority portals
let sharedIssue = {
  id: 'iss-e2e-1',
  city_id: 'city-bhopal',
  category_id: 'cat-roads',
  department_id: 'dept-roads' as string | null,
  assigned_to: null as string | null,
  title: 'Collapsed Storm Drain Near Bus Stand',
  location: { type: 'Point', coordinates: [77.434, 23.233] },
  location_name: 'Habibganj Road',
  locality: 'MP Nagar',
  status: 'reported' as IssueStatus,
  severity_override: 4 as number | null,
  due_at: null as string | null,
  rejection_reason: null as string | null,
  resolution_note: null as string | null,
  created_by: 'e2e-cit-1',
  created_at: '2026-11-28T08:00:00Z',
  updated_at: '2026-11-28T08:00:00Z',
  verified_at: null as string | null,
  assigned_at: null as string | null,
  in_progress_at: null as string | null,
  resolved_at: null as string | null,
  is_demo: false,
};

let sharedMedia = [
  {
    id: 'med-orig-1',
    issue_id: 'iss-e2e-1',
    report_id: 'rep-orig-1',
    uploaded_by: 'e2e-cit-1',
    purpose: 'report',
    media_type: 'photo',
    storage_path: 'e2e-cit-1/before.jpg',
    created_at: '2026-11-28T08:00:00Z',
  },
];

let sharedHistory: Array<{
  id: string;
  issue_id: string;
  from_status: IssueStatus | null;
  to_status: IssueStatus;
  changed_by: string;
  note: string | null;
  created_at: string;
}> = [];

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
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    functions: { invoke: vi.fn() },
    rpc: (...args: unknown[]) => mockRpc(...args),
    storage: {
      from: () => ({
        createSignedUrl: vi.fn((path: string) =>
          Promise.resolve({ data: { signedUrl: `https://signed.test/${path}` }, error: null })
        ),
        upload: (...args: unknown[]) => mockUpload(...args),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const allProfiles = [ADMIN_USER, AUTH_USER, CITIZEN_USER];
        const resolved = Promise.resolve({ data: allProfiles, error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          single: () => Promise.resolve({ data: activeUser, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
      }
      if (table === 'authority_assignments') {
        return createChain(
          activeUser.role === 'authority' || activeUser.role === 'admin'
            ? [
                {
                  id: 'assign-e2e-1',
                  user_id: AUTH_USER.id,
                  department_id: 'dept-roads',
                  city_id: 'city-bhopal',
                  can_verify: true,
                  can_assign: true,
                  can_resolve: true,
                  can_reject: false,
                  is_active: true,
                  created_at: '2026-11-01T00:00:00Z',
                },
              ]
            : []
        );
      }
      if (table === 'cities') {
        return createChain([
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
      if (table === 'issues') return createChain([sharedIssue]);
      if (table === 'reports') {
        return createChain([
          {
            id: 'rep-orig-1',
            issue_id: 'iss-e2e-1',
            user_id: 'e2e-cit-1',
            kind: 'original',
            description: 'Drain slab collapsed near bus shelter.',
            urgency: 3,
            people_affected: 50,
            created_at: '2026-11-28T08:00:00Z',
          },
          {
            id: 'rep-sup-1',
            issue_id: 'iss-e2e-1',
            user_id: 'e2e-admin-1',
            kind: 'support',
            description: null,
            urgency: 3,
            people_affected: 25,
            created_at: '2026-11-28T09:00:00Z',
          },
        ]);
      }
      if (table === 'media') return createChain(sharedMedia);
      if (table === 'status_history') return createChain(sharedHistory);
      if (table === 'settings') {
        return createChain([
          { key: 'hotspot_cluster', value: { distance_meters: 300, min_points: 3 } },
          { key: 'map_tile_url', value: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
        ]);
      }
      return createChain([]);
    },
  },
}));

describe('Phase 10: Integrated Three-Portal End-to-End Workflows (Workflows 3–6 & Route Integration)', () => {
  beforeEach(async () => {
    cleanup();
    vi.clearAllMocks();
    await i18n.changeLanguage('en');

    activeUser = ADMIN_USER;
    sharedIssue = {
      ...sharedIssue,
      status: 'reported',
      assigned_to: null,
      verified_at: null,
      assigned_at: null,
      in_progress_at: null,
      resolved_at: null,
      resolution_note: null,
    };
    sharedMedia = [sharedMedia[0]];
    sharedHistory = [];

    mockUpload.mockResolvedValue({ error: null });
    mockGetSession.mockImplementation(async () => ({
      data: { session: { user: { id: activeUser.id, email: `${activeUser.id}@cityscope.gov` } } },
    }));
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    mockRpc.mockImplementation(async (fn: string, params?: Record<string, unknown>) => {
      if (fn === 'admin_list_accounts') {
        return {
          data: [
            {
              id: AUTH_USER.id,
              email: 'kabir@cityscope.gov',
              full_name: AUTH_USER.full_name,
              role: 'authority',
              phone: null,
              language: 'en',
              is_active: true,
              created_at: '2026-11-01T00:00:00Z',
              report_count: 0,
            },
          ],
          error: null,
        };
      }
      if (fn === 'admin_list_issues_with_priority') {
        return {
          data: [
            {
              issue_id: sharedIssue.id,
              priority_score: 76,
              priority_level: 'critical',
              is_overdue: false,
              priority_breakdown: null,
            },
          ],
          error: null,
        };
      }
      if (fn === 'admin_assign_issue') {
        sharedIssue = {
          ...sharedIssue,
          department_id: (params?.p_department_id as string | null) ?? sharedIssue.department_id,
          assigned_to: (params?.p_assigned_to as string | null) ?? null,
          assigned_at: '2026-11-29T08:05:00Z',
        };
        return { data: null, error: null };
      }
      if (fn === 'authority_list_priority_issues') {
        return {
          data: [
            {
              issue_id: sharedIssue.id,
              city_id: sharedIssue.city_id,
              category_id: sharedIssue.category_id,
              department_id: sharedIssue.department_id,
              assigned_to: sharedIssue.assigned_to,
              title: sharedIssue.title,
              status: sharedIssue.status,
              severity_override: sharedIssue.severity_override,
              effective_severity: 4,
              latitude: 23.233,
              longitude: 77.434,
              location_name: sharedIssue.location_name,
              locality: sharedIssue.locality,
              rejection_reason: null,
              resolution_note: sharedIssue.resolution_note,
              created_at: sharedIssue.created_at,
              updated_at: sharedIssue.updated_at,
              verified_at: sharedIssue.verified_at,
              assigned_at: sharedIssue.assigned_at,
              in_progress_at: sharedIssue.in_progress_at,
              resolved_at: sharedIssue.resolved_at,
              due_at: sharedIssue.due_at,
              report_count: 2,
              supporter_count: 1,
              total_people_affected: 75,
              orig_urgency: 3,
              avg_urgency: 3,
              original_description: 'Drain slab collapsed near bus shelter.',
              priority_score: 76,
              priority_level: 'critical',
              is_overdue: false,
              priority_breakdown: null,
              can_verify: true,
              can_assign: true,
              can_resolve: true,
              can_reject: false,
            },
          ],
          error: null,
        };
      }
      if (fn === 'authority_get_issue_reports') {
        return { data: [], error: null };
      }
      if (fn === 'transition_issue_status') {
        const action = String(params?.p_action ?? '');
        const note = typeof params?.p_note === 'string' ? params.p_note : null;
        const prev = sharedIssue.status;
        if (action === 'verify') sharedIssue = { ...sharedIssue, status: 'verified' };
        if (action === 'assign') sharedIssue = { ...sharedIssue, status: 'assigned', assigned_to: AUTH_USER.id };
        if (action === 'start_progress') sharedIssue = { ...sharedIssue, status: 'in_progress' };
        if (action === 'resolve') {
          const storagePath = String(params?.p_resolution_storage_path ?? '');
          sharedIssue = {
            ...sharedIssue,
            status: 'resolved',
            resolution_note: note,
            resolved_at: '2026-11-29T09:00:00Z',
          };
          if (storagePath) {
            sharedMedia = [
              ...sharedMedia,
              {
                id: 'med-res-e2e',
                issue_id: sharedIssue.id,
                report_id: 'rep-res',
                uploaded_by: AUTH_USER.id,
                purpose: 'resolution',
                media_type: 'photo',
                storage_path: storagePath,
                created_at: '2026-11-29T09:00:00Z',
              },
            ];
          }
        }
        sharedHistory = [
          ...sharedHistory,
          {
            id: `h-${sharedHistory.length + 1}`,
            issue_id: sharedIssue.id,
            from_status: prev,
            to_status: sharedIssue.status,
            changed_by: activeUser.id,
            note,
            created_at: '2026-11-29T09:00:00Z',
          },
        ];
        return { data: null, error: null };
      }
      if (fn === 'get_heatmap') {
        return {
          data: [
            {
              latitude: 23.233,
              longitude: 77.434,
              weight: 0.9,
              category_id: 'cat-roads',
              issue_count: 1,
              report_count: 2,
              avg_priority_score: 76,
              is_blurred: false,
            },
          ],
          error: null,
        };
      }
      if (fn === 'get_hotspots') {
        return {
          data: [
            {
              cluster_id: 1,
              city_id: 'city-bhopal',
              centroid_latitude: 23.233,
              centroid_longitude: 77.434,
              issue_count: 3,
              total_reports: 7,
              total_supporters: 4,
              total_people_affected: 95,
              dominant_category_id: 'cat-roads',
              locality: 'MP Nagar',
              avg_priority_score: 68,
              max_priority_score: 76,
              max_priority_level: 'critical',
              radius_meters: 150,
              has_individual: false,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  it('executes Workflow 3 (Admin Assign -> Authority Resolve w/ Proof) and Workflow 4 (Admin Monitoring & Analytics)', async () => {
    // 1. Admin assigns issue to Roads Officer Kabir
    window.history.pushState({}, '', '/admin/issues');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect' }));
    const officerSelect = await screen.findByLabelText('Assigned Municipal Officer');
    fireEvent.change(officerSelect, { target: { value: AUTH_USER.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign Officer' }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'admin_assign_issue',
        expect.objectContaining({
          p_issue_id: 'iss-e2e-1',
          p_department_id: 'dept-roads',
          p_assigned_to: AUTH_USER.id,
        })
      );
    });

    // 2. Authority signs in -> verifies -> accepts -> starts progress -> resolves w/ proof
    cleanup();
    activeUser = AUTH_USER;
    window.history.pushState({}, '', '/authority/issues/iss-e2e-1');
    const OrigImage = globalThis.Image;
    class MockImage {
      width = 800;
      height = 600;
      onload: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('Image', MockImage);
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:e2e-after');
    URL.revokeObjectURL = vi.fn();

    try {
      const { container } = render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Verify Issue' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Advance to Assigned' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Advance to In Progress' }));

      await waitFor(() => {
        expect(sharedIssue.status).toBe('in_progress');
        expect(screen.queryByRole('button', { name: 'Advance to In Progress' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Resolve with Proof' })).not.toBeDisabled();
      });

      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.change(fileInput, {
        target: { files: [new File(['proof'], 'resolved.jpg', { type: 'image/jpeg' })] },
      });
      fireEvent.change(
        screen.getByPlaceholderText('Describe the resolution work completed...'),
        { target: { value: 'Precast slab installed and road reopened.' } }
      );
      fireEvent.click(screen.getByRole('button', { name: 'Resolve with Proof' }));

      await waitFor(() => {
        expect(sharedIssue.status).toBe('resolved');
        expect(sharedHistory.length).toBe(4);
      });
    } finally {
      vi.stubGlobal('Image', OrigImage);
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }

    // 3. Admin monitors resolved evidence on /admin/resolved & updated resolution stats on /admin/analytics
    cleanup();
    activeUser = ADMIN_USER;
    window.history.pushState({}, '', '/admin/resolved');
    render(<App />);
    expect(await screen.findByText('Collapsed Storm Drain Near Bus Stand')).toBeInTheDocument();
    expect(screen.getByText('Precast slab installed and road reopened.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Analytics' }));
    expect(await screen.findByText('Department Performance & Resolution')).toBeInTheDocument();
    expect(screen.getAllByText('100%').length).toBeGreaterThanOrEqual(2);
  });

  it('executes Workflow 5 (Map Heatmap & Hotspot Inspection) and Workflow 6 (RBAC & /citizen/* redirect)', async () => {
    // Workflow 5: Admin Live Map heatmap -> hotspots -> inspect matching issue
    window.history.pushState({}, '', '/admin/map');
    render(<App />);
    const hotspotCard = await screen.findByRole('button', { name: /MP Nagar.*3 Issues in Hotspot/i });
    fireEvent.click(hotspotCard);
    expect(await screen.findByText('Hotspot Cluster #1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Issue Management' })).toHaveAttribute(
      'href',
      '/admin/issues?category=cat-roads&locality=MP+Nagar'
    );

    // Workflow 6a: Citizen cannot access /admin or /authority -> redirected cleanly away
    cleanup();
    activeUser = CITIZEN_USER;
    window.history.pushState({}, '', '/admin/accounts');
    render(<App />);
    expect(screen.queryByText('Users & Municipal Authority Accounts')).not.toBeInTheDocument();

    cleanup();
    window.history.pushState({}, '', '/authority');
    render(<App />);
    expect(screen.queryByText('Priority Department Queue')).not.toBeInTheDocument();

    // Workflow 6b: /citizen/report route forwards cleanly to /portal/report
    cleanup();
    window.history.pushState({}, '', '/citizen/report');
    render(<App />);
    expect(await screen.findByRole('link', { name: '/portal/report' })).toHaveAttribute(
      'href',
      '/portal/report'
    );
  });
});
