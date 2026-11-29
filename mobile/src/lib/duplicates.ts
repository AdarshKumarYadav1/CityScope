import { supabase } from './supabase';

export type IssueStatus =
  | 'reported'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export interface SimilarIssueMatch {
  issue_id: string;
  category_id: string;
  title: string;
  status: IssueStatus;
  supporter_count: number;
  report_count: number;
  total_people_affected: number;
  distance_meters: number | null;
  location_name: string | null;
  locality: string | null;
  is_title_similar: boolean;
  is_individual: boolean;
  created_at: string;
  already_supported: boolean;
  is_own_issue: boolean;
}

export interface SubmitReportResult {
  issue_id: string;
  report_id: string;
  kind: 'original' | 'support';
  report_count: number;
  supporter_count: number;
  total_people_affected: number;
}

export function isRpcMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return (
    error?.code === 'PGRST202' ||
    error?.code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

export async function findSimilarIssues(params: {
  categoryId: string;
  latitude: number;
  longitude: number;
  title: string;
}): Promise<{ matches: SimilarIssueMatch[]; rpcMissing: boolean }> {
  const { data, error } = await supabase.rpc('find_similar_issues', {
    p_category_id: params.categoryId,
    p_latitude: params.latitude,
    p_longitude: params.longitude,
    p_title: params.title.trim(),
  });

  if (error) {
    if (isRpcMissingError(error)) {
      // Phase 4 migration not yet applied on remote DB: skip duplicate check safely
      return { matches: [], rpcMissing: true };
    }
    throw error;
  }

  return {
    matches: Array.isArray(data) ? (data as SimilarIssueMatch[]) : [],
    rpcMissing: false,
  };
}

export async function submitNewIssueReport(params: {
  categoryId: string;
  title: string;
  description: string | null;
  latitude: number;
  longitude: number;
  urgency: 1 | 2 | 3;
  peopleAffected: number;
  media: Array<{ storage_path: string }>;
}): Promise<SubmitReportResult> {
  const { data, error } = await supabase.rpc('submit_report', {
    p_issue_id: null,
    p_category_id: params.categoryId,
    p_title: params.title.trim(),
    p_description: params.description,
    p_latitude: params.latitude,
    p_longitude: params.longitude,
    p_urgency: params.urgency,
    p_people_affected: params.peopleAffected,
    p_media: params.media,
  });

  if (error) {
    if (isRpcMissingError(error)) {
      // Fallback to Phase 3 submit_new_issue if Phase 4 migration is not yet deployed
      const legacy = await supabase.rpc('submit_new_issue', {
        p_category_id: params.categoryId,
        p_title: params.title.trim(),
        p_description: params.description,
        p_latitude: params.latitude,
        p_longitude: params.longitude,
        p_urgency: params.urgency,
        p_people_affected: params.peopleAffected,
        p_media: params.media,
      });
      if (legacy.error) throw legacy.error;
      return {
        issue_id: String(legacy.data),
        report_id: '',
        kind: 'original',
        report_count: 1,
        supporter_count: 0,
        total_people_affected: params.peopleAffected,
      };
    }
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error('ERR_SUBMIT_EMPTY_RESPONSE');
  }
  return row as SubmitReportResult;
}

export async function submitSupportReport(params: {
  issueId: string;
  urgency?: 1 | 2 | 3 | null;
  peopleAffected?: number | null;
}): Promise<SubmitReportResult> {
  const { data, error } = await supabase.rpc('submit_report', {
    p_issue_id: params.issueId,
    p_urgency: params.urgency ?? null,
    p_people_affected: params.peopleAffected ?? null,
  });

  if (error) {
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error('ERR_SUBMIT_EMPTY_RESPONSE');
  }
  return row as SubmitReportResult;
}
