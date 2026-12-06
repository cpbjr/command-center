/**
 * The audit card has three states: no row, a pending request stub, and a
 * finished audit. They used to be collapsed into one truthy check, so a 5 of 5
 * audit that landed after the request read as 0 or N/A.
 *
 * A row that exists but is neither the pending stub nor scored falls through to
 * `complete`, which keeps the existing score block rendering (N/A) for legacy
 * rows instead of inventing a fourth state.
 */
export type AuditState = 'none' | 'pending' | 'complete'

/** The two columns the state branch reads off one `wpa_audits` row. */
export interface AuditRowShape {
  score: number | null
  pitch_summary: string | null
}

/** The prefix `useRequestAudit` writes into `pitch_summary` for a queued audit. */
export const PENDING_PITCH_PREFIX = 'MANUAL_AUDIT_'

/**
 * True only for the stub the request mutation inserts: the row exists, it has
 * no score yet, and its pitch line is the MANUAL_AUDIT_ request marker.
 */
export function isPendingAudit(row: AuditRowShape | null | undefined): boolean {
  if (!row) return false
  if (typeof row.score === 'number') return false
  return (row.pitch_summary ?? '').startsWith(PENDING_PITCH_PREFIX)
}

/**
 * `none` for no row, `pending` for the in-flight stub, `complete` for anything
 * that already carries a score (a real 0 included).
 */
export function auditState(row: AuditRowShape | null | undefined): AuditState {
  if (!row) return 'none'
  return isPendingAudit(row) ? 'pending' : 'complete'
}
