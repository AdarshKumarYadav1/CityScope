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
      circleMarker: vi.fn(() => noopLayer),
    },
  };
});

const mockRpc = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockUpload = vi.fn();

const AUTH_PROFILE = {
  id: 'auth-officer-7',
  full_name: 'Officer Meera',
  role: 'authority',
  language: 'en',
  is_active: true,
};

let issueState = {
  issue_id: 'iss-p7-1',
  city_id: 'city-bhopal',
  category_id: 'cat-roads',
  department_id: 'dept-roads',
  assigned_to: null as string | null,
  title: 'Damaged culvert near Link Road',
  status: 'reported' as IssueStatus,
  severity_override: 4,
  effective_severity: 4,
  latitude: 23.24,
  longitude: 77.42,
  location_name: 'Link Road No. 2',
  locality: 'TT Nagar',
  rejection_reason: null as string | null,
  resolution_note: null as string | null,
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
  verified_at: null as string | null,
  assigned_at: null as string | null,
  in_progress_at: null as string | null,
  resolved_at: null as string | null,
  due_at: null as string | null,
  report_count: 5,
  supporter_count: 4,
  total_people_affected: 60,
  orig_urgency: 3,
  avg_urgency: 3,
  original_description: 'Deep culvert break across lane.',
  priority_score: 79.5,
  priority_level: 'critical',
  is_overdue: true,
  priority_breakdown: null,
  can_verify: true,
  can_assign: true,
  can_resolve: true,
  can_reject: false,
};

let historyRows: Array<{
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
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'https://img.test/proof.jpg' }, error: null }),
        upload: (...args: unknown[]) => mockUpload(...args),
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const resolved = Promise.resolve({ data: [AUTH_PROFILE], error: null });
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          single: () => Promise.resolve({ data: AUTH_PROFILE, error: null }),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            resolved.then(onFulfilled, onRejected),
        };
        return chain;
      }
      if (table === 'authority_assignments') {
        return createChain([
          {
            id: 'assign-p7',
            user_id: AUTH_PROFILE.id,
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
            default_severity: 3,
            is_individual: false,
            default_department_id: 'dept-roads',
            sort_order: 1,
            is_active: true,
          },
        ]);
      }
      if (table === 'status_history') return createChain(historyRows);
      if (table === 'media') {
        return createChain([
          {
            id: 'med-vid-1',
            issue_id: 'iss-p7-1',
            report_id: 'rep-1',
            uploaded_by: 'cit-1',
            purpose: 'report',
            media_type: 'video',
            storage_path: 'cit-1/culvert.mp4',
            created_at: '2026-11-20T09:00:00Z',
          },
        ]);
      }
      return createChain([]);
    },
  },
}));

describe('Phase 7: Complete Authority Workflow (Verify -> Accept -> In Progress -> Progress Note -> Resolve)', () => {
  beforeEach(async () => {
    cleanup();
    vi.clearAllMocks();
    await i18n.changeLanguage('en');

    issueState = {
      ...issueState,
      assigned_to: null,
      status: 'reported',
      verified_at: null,
      assigned_at: null,
      in_progress_at: null,
      resolved_at: null,
      due_at: null,
      resolution_note: null,
      is_overdue: true,
    };
    historyRows = [];

    mockUpload.mockResolvedValue({ error: null });
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: AUTH_PROFILE.id, email: 'meera@cityscope.gov' } } },
    });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    mockRpc.mockImplementation(async (fnName: string, params?: Record<string, unknown>) => {
      if (fnName === 'authority_list_priority_issues') {
        return { data: [issueState], error: null };
      }
      if (fnName === 'authority_get_issue_reports') {
        return {
          data: [
            {
              report_id: 'rep-1',
              kind: 'original',
              description: 'Deep culvert break across lane.',
              urgency: 3,
              people_affected: 60,
              created_at: '2026-11-20T09:00:00Z',
            },
          ],
          error: null,
        };
      }
      if (fnName === 'transition_issue_status') {
        const action = String(params?.p_action ?? '');
        const note = typeof params?.p_note === 'string' ? params.p_note : null;
        const prev = issueState.status;
        if (action === 'verify') {
          issueState = { ...issueState, status: 'verified', verified_at: '2026-11-29T08:00:00Z' };
        } else if (action === 'assign') {
          issueState = {
            ...issueState,
            status: 'assigned',
            assigned_to: AUTH_PROFILE.id,
            assigned_at: '2026-11-29T08:05:00Z',
            due_at: typeof params?.p_due_at === 'string' ? params.p_due_at : null,
          };
        } else if (action === 'start_progress') {
          issueState = {
            ...issueState,
            status: 'in_progress',
            in_progress_at: '2026-11-29T08:10:00Z',
          };
        } else if (action === 'resolve') {
          issueState = {
            ...issueState,
            status: 'resolved',
            resolution_note: note,
            resolved_at: '2026-11-29T08:20:00Z',
            is_overdue: false,
          };
        }
        historyRows = [
          ...historyRows,
          {
            id: `hist-${historyRows.length + 1}`,
            issue_id: issueState.issue_id,
            from_status: prev,
            to_status: issueState.status,
            changed_by: AUTH_PROFILE.id,
            note,
            created_at: '2026-11-29T08:15:00Z',
          },
        ];
        return { data: null, error: null };
      }
      return { data: null, error: null };
    });
  });

  it('supports video media viewing, status progression, intermediate field progress notes, and mandatory photo+note resolution', async () => {
    window.history.pushState({}, '', '/authority/issues/iss-p7-1');
    const { container } = render(<App />);

    expect(await screen.findByRole('heading', { name: 'Damaged culvert near Link Road' })).toBeInTheDocument();
    expect(screen.getByText('Department pool')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();

    // Renders citizen video evidence cleanly
    await waitFor(() => {
      const videoEl = container.querySelector('video');
      expect(videoEl).not.toBeNull();
      expect(videoEl?.getAttribute('src')).toBe('https://img.test/proof.jpg');
    });

    // Step 1: Verify issue
    fireEvent.click(screen.getByRole('button', { name: 'Verify Issue' }));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('transition_issue_status', {
        p_issue_id: 'iss-p7-1',
        p_action: 'verify',
        p_note: null,
        p_department_id: null,
        p_assigned_to: null,
        p_due_at: null,
        p_resolution_storage_path: null,
      });
    });

    // Step 2: Accept / Assign with target due date
    const dueInput = await waitFor(() => {
      const el = container.querySelector('input[type="date"]') as HTMLInputElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.change(dueInput, { target: { value: '2026-12-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Advance to Assigned' }));

    await waitFor(() => {
      expect(screen.getByText('Assigned to you')).toBeInTheDocument();
      expect(mockRpc).toHaveBeenCalledWith(
        'transition_issue_status',
        expect.objectContaining({
          p_issue_id: 'iss-p7-1',
          p_action: 'assign',
          p_due_at: new Date('2026-12-15').toISOString(),
        })
      );
    });

    // Step 3: Start Progress
    fireEvent.click(await screen.findByRole('button', { name: 'Advance to In Progress' }));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        'transition_issue_status',
        expect.objectContaining({ p_action: 'start_progress' })
      );
    });

    // Step 4: Validate & Post intermediate Field Progress Note
    fireEvent.click(screen.getByRole('button', { name: 'Post Progress Note' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please enter a progress note before posting.'
    );

    fireEvent.change(screen.getByLabelText('Field Progress Update'), {
      target: { value: 'Crew poured reinforcing concrete slab.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post Progress Note' }));

    expect(await screen.findByText('Progress note recorded in timeline.')).toBeInTheDocument();
    expect(await screen.findByText('Crew poured reinforcing concrete slab.')).toBeInTheDocument();

    // Step 5: Reject resolve without photo & note, then upload photo & resolve
    const resolveBtn = screen.getByRole('button', { name: 'Resolve with Proof' });
    fireEvent.click(resolveBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Both an after-photo and a resolution note are mandatory to resolve.'
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    // Simulate image decoding completing in jsdom so uploadResolutionPhoto executes storage.upload
    const OrigImage = globalThis.Image;
    class MockImage {
      width = 800;
      height = 600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('Image', MockImage);
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-after');
    URL.revokeObjectURL = vi.fn();

    try {
      const afterFile = new File(['img-bytes'], 'after.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [afterFile] } });
      fireEvent.change(
        screen.getByPlaceholderText('Describe the resolution work completed...'),
        { target: { value: 'Culvert slab rebuilt and reopened for traffic.' } }
      );
      fireEvent.click(resolveBtn);

      await waitFor(() => {
        expect(mockUpload).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith(
          'transition_issue_status',
          expect.objectContaining({
            p_issue_id: 'iss-p7-1',
            p_action: 'resolve',
            p_note: 'Culvert slab rebuilt and reopened for traffic.',
            p_resolution_storage_path: expect.stringMatching(/^auth-officer-7\/res-/),
          })
        );
        expect(screen.getByText('Issue status transitioned to Resolved.')).toBeInTheDocument();
      });
    } finally {
      vi.stubGlobal('Image', OrigImage);
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });
});
