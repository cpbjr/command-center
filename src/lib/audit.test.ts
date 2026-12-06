import { describe, expect, it } from 'vitest'
import { auditState, isPendingAudit } from './audit'

// Shapes are the live ones. The pending stub is exactly what `useRequestAudit`
// writes to `wpa_audits` (src/hooks/use-businesses.ts:407-417): score null,
// pitch_summary `MANUAL_AUDIT_REQUESTED - <timestamp>`, audited_at timestamp.
const pendingStub = {
  score: null,
  pitch_summary: 'MANUAL_AUDIT_REQUESTED - 2026-12-06T03:44:00Z',
}

// Audit #935, business edf67c28-c095-4774-a49c-bcb0e48637f2, scored 5.
const completedRow = {
  score: 5,
  pitch_summary: 'Strong local signals, thin service copy.',
}

const zeroRow = {
  score: 0,
  pitch_summary: 'No schema markup, NAP mismatch, slow mobile page.',
}

describe('audit state branch', () => {
  it('is none only when there is no audit row', () => {
    expect(auditState(null)).toBe('none')
    expect(auditState(undefined)).toBe('none')
    expect(isPendingAudit(null)).toBe(false)
  })

  it('is pending for the MANUAL_AUDIT_ stub the request mutation writes', () => {
    expect(isPendingAudit(pendingStub)).toBe(true)
    expect(auditState(pendingStub)).toBe('pending')
  })

  it('is complete for a scored audit', () => {
    expect(isPendingAudit(completedRow)).toBe(false)
    expect(auditState(completedRow)).toBe('complete')
  })

  it('is complete, not none and not pending, for a genuine zero score', () => {
    const state = auditState(zeroRow)
    expect(state).toBe('complete')
    expect(state).not.toBe('none')
    expect(state).not.toBe('pending')
  })

  it('is complete when the score landed but the MANUAL_AUDIT_ pitch line is still there', () => {
    expect(
      auditState({ score: 5, pitch_summary: pendingStub.pitch_summary }),
    ).toBe('complete')
  })

  // The hook's 15s refetch is gated on this predicate, so this is the proof
  // that the timer stops: a scored row (including 0) is never pending, so the
  // gate is off and no further refetch is scheduled.
  it('turns the pending refetch gate off as soon as the score lands', () => {
    expect(isPendingAudit(pendingStub)).toBe(true)
    expect(isPendingAudit({ ...pendingStub, score: 5 })).toBe(false)
    expect(isPendingAudit({ ...pendingStub, score: 0 })).toBe(false)
    expect(isPendingAudit(completedRow)).toBe(false)
    expect(isPendingAudit(zeroRow)).toBe(false)
  })
})
