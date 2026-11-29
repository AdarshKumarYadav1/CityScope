/**
 * Explicit capability flags reflecting the current Supabase migrations (00001 - 00013).
 * Components still gracefully handle PGRST202/42883 if remote migrations 00012-00013
 * have not yet been applied.
 */
export const BACKEND_CAPABILITIES = {
  /** Phase 5: SQL priority scoring view/RPC is not yet present in supabase/migrations/ */
  priorityScoringRpc: false,
  /** Phase 6: get_heatmap(city, category, statuses) & ST_ClusterDBSCAN RPC not yet deployed */
  heatmapRpc: false,
  /** Attribute updates & DB-enforced status workflow transitions (migration 00013) */
  issueAttributeUpdate: true,
  workflowTransitionRpc: true,
  /** Municipal Authority portal & account management (migrations 00012-00013) */
  authorityPortal: true,
  adminAccountManagement: true,
  /** Phase 8: notifications table + Realtime + read_at update exist; auto triggers pending Phase 8 */
  notificationsTable: true,
  notificationTriggers: false,
} as const;
