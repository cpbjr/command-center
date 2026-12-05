import { describe, it, expect } from 'vitest'
import { isDueOrOverdue } from './due'

describe('isDueOrOverdue', () => {
  const today = new Date(2026, 11, 5, 8, 0, 0)

  it('is true on the due date itself', () => {
    expect(isDueOrOverdue('2026-12-05', today)).toBe(true)
  })

  it('is true for an earlier date', () => {
    expect(isDueOrOverdue('2026-12-04', today)).toBe(true)
  })

  it('is false for a later date', () => {
    expect(isDueOrOverdue('2026-12-06', today)).toBe(false)
  })

  it('compares calendar parts, not UTC instants', () => {
    // Late evening on the 5th is still the 5th by local calendar parts.
    expect(isDueOrOverdue('2026-12-05', new Date(2026, 11, 5, 23, 59, 0))).toBe(true)
  })

  it('never treats a blank or missing date as due', () => {
    expect(isDueOrOverdue(null, today)).toBe(false)
    expect(isDueOrOverdue(undefined, today)).toBe(false)
    expect(isDueOrOverdue('', today)).toBe(false)
    expect(isDueOrOverdue('not a date', today)).toBe(false)
  })
})
