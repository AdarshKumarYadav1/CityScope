import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
      Layer: class {},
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
const mockSettingsUpdate = vi.fn();

const ADMIN_PROFILE = {
  id: 'admin-9',
  full_name: 'Platform Admin',
  role: 'admin',
  language: 'en',
  is_active: true,
};

function createChain(data: unknown, onUpdate?: (payload: unknown) => void) {
  const resolved = Promise.resolve({ data, error: null });
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    in: () => chain,
    limit: () => chain,
    update: (payload: unknown) => {
      onUpdate?.(payload);
      return chain;
    },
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
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: null }, error: null }),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const list = [
          ADMIN_PROFILE,
          { id: 'cit-1', full_name: 'Riya Sharma', role: 'citizen', language: 'en', is_active: true },
          { id: 'cit-2', full_name: 'Aman Verma', role: 'citizen', language: 'en', is_active: true },
        ];
        const resolved = Promise.resolve({ data: list, error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          single: () => Promise.resolve({ data: ADMIN_PROFILE, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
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
          { id: 'dept-roads', name_en: 'Roads Department', name_hi: 'सड़क विभाग', created_at: '2026-11-01T00:00:00Z' },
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
            id: 'iss-p9-1',
            city_id: 'city-bhopal',
            category_id: 'cat-roads',
            department_id: 'dept-roads',
            title: 'Major Junction Crater',
            location: { type: 'Point', coordinates: [77.43, 23.23] },
            location_name: 'MP Nagar',
            locality: 'MP Nagar',
            status: 'resolved',
            severity_override: 4,
            assigned_to: 'auth-1',
            created_by: 'cit-1',
            created_at: '2026-11-20T00:00:00Z',
            resolved_at: '2026-11-22T00:00:00Z',
            is_demo: false,
          },
        ]);
      }
      if (table === 'reports') {
        return createChain([
          {
            id: 'rep-orig',
            issue_id: 'iss-p9-1',
            user_id: 'cit-1',
            kind: 'original',
            description: 'Deep hole right in bus lane.',
            urgency: 3,
            people_affected: 50,
            created_at: '2026-11-20T00:00:00Z',
          },
          {
            id: 'rep-sup',
            issue_id: 'iss-p9-1',
            user_id: 'cit-2',
            kind: 'support',
            description: null,
            urgency: 3,
            people_affected: 25,
            created_at: '2026-11-21T00:00:00Z',
          },
        ]);
      }
      if (table === 'authority_assignments') {
        return createChain([
          {
            id: 'aa-1',
            user_id: 'auth-1',
            department_id: 'dept-roads',
            city_id: null,
            can_verify: true,
            can_assign: true,
            can_resolve: true,
            can_reject: false,
            is_active: true,
            created_at: '2026-11-01T00:00:00Z',
          },
        ]);
      }
      if (table === 'settings') {
        return createChain(
          [
            {
              key: 'notification_settings',
              value: {
                notify_admins_on_new_issue: true,
                notify_citizens_on_status: true,
                notify_citizens_on_progress_note: true,
              },
            },
          ],
          mockSettingsUpdate
        );
      }
      return createChain([]);
    },
  },
}));

describe('Phase 9: Admin Supporting Reports, Department Performance, Notification Settings & Role Toggle', () => {
  beforeEach(async () => {
    cleanup();
    vi.clearAllMocks();
    await i18n.changeLanguage('en');

    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: ADMIN_PROFILE.id, email: 'admin@cityscope.gov' } } },
    });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    mockRpc.mockImplementation(async (fnName: string) => {
      if (fnName === 'admin_list_accounts') {
        return {
          data: [
            {
              id: 'auth-1',
              email: 'roads@cityscope.gov',
              full_name: 'Officer Arjun',
              role: 'authority',
              phone: null,
              language: 'en',
              is_active: true,
              created_at: '2026-11-01T00:00:00Z',
              report_count: 0,
            },
            {
              id: 'cit-1',
              email: 'riya@citizen.in',
              full_name: 'Riya Sharma',
              role: 'citizen',
              phone: null,
              language: 'en',
              is_active: true,
              created_at: '2026-11-10T00:00:00Z',
              report_count: 1,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'admin_list_issues_with_priority') {
        return {
          data: [
            {
              issue_id: 'iss-p9-1',
              priority_score: 62,
              priority_level: 'high',
              is_overdue: false,
              priority_breakdown: null,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  it('displays original + supporting reports inside IssueDetailDrawer and Department Performance in Analytics', async () => {
    window.history.pushState({}, '', '/admin/issues');
    render(<App />);

    const inspectBtn = await screen.findByRole('button', { name: 'Inspect' });
    fireEvent.click(inspectBtn);

    expect(await screen.findByText('Submitted & Supporting Reports (2)')).toBeInTheDocument();
    expect(screen.getByText('Original Report')).toBeInTheDocument();
    expect(screen.getByText('I Face This Too')).toBeInTheDocument();
    expect(screen.getByText('Riya Sharma')).toBeInTheDocument();
    expect(screen.getByText('Aman Verma')).toBeInTheDocument();

    // Close drawer and navigate to Analytics -> Department Performance table
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('link', { name: 'Analytics' }));

    expect(await screen.findByText('Department Performance & Resolution')).toBeInTheDocument();
    expect(screen.getAllByText('Roads Department').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('100%').length).toBeGreaterThanOrEqual(2);
  });

  it('saves notification_settings and shows department officer counts & account role toggles', async () => {
    window.history.pushState({}, '', '/admin/settings');
    render(<App />);

    // Open Detection & Map tab and save Notification Settings
    fireEvent.click(await screen.findByRole('tab', { name: 'Detection & Map' }));
    expect(await screen.findByText('Notification Triggers & Alerts')).toBeInTheDocument();
    const newIssueToggle = screen.getByLabelText(
      'Notify active admins when a new citizen report is submitted'
    );
    fireEvent.click(newIssueToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(mockSettingsUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          value: expect.objectContaining({ notify_admins_on_new_issue: false }),
        })
      );
    });

    // Open Departments tab and verify Active Officers count & Manage in Accounts link
    fireEvent.click(screen.getByRole('tab', { name: 'Departments' }));
    expect(await screen.findByText('Active Officers')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage in Accounts' })).toHaveAttribute(
      'href',
      '/admin/accounts'
    );

    // Navigate to Accounts, switch to Citizens tab, and promote Citizen -> Authority
    fireEvent.click(screen.getByRole('link', { name: 'Users & Authorities' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Citizens' }));
    const promoteBtn = await screen.findByRole('button', { name: 'Promote to Authority' });
    fireEvent.click(promoteBtn);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('admin_update_account', {
        p_target_user_id: 'cit-1',
        p_role: 'authority',
        p_is_active: null,
        p_full_name: null,
        p_phone: null,
      });
    });
  });
});
