/**
 * Explicit capability flags reflecting the current Supabase migrations (00001 - 00009).
 * Prevents the frontend from simulating or bypassing database-enforced rules that
 * belong to later backend phases (Phases 5-8 of the CityScope blueprint).
 */
export const BACKEND_CAPABILITIES = {
  /** Phase 5: SQL priority scoring view/RPC is not yet present in supabase/migrations/ */
  priorityScoringRpc: false,
  /** Phase 6: get_heatmap(city, category, statuses) & ST_ClusterDBSCAN RPC not yet deployed */
  heatmapRpc: false,
  /**
   * Phase 7: status_history & media (purpose='resolution') INSERTs are revoked from authenticated.
   * Safe direct admin updates on `issues` (department_id, severity_override) are enabled;
   * status transitions & resolution proof require Phase 7 database RPCs.
   */
  issueAttributeUpdate: true,
  workflowTransitionRpc: false,
  /** Phase 8: notifications table + Realtime + read_at update exist; auto triggers pending Phase 8 */
  notificationsTable: true,
  notificationTriggers: false,
} as const;
