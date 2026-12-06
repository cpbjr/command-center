import { describe, expect, it } from 'vitest'
import { localIsoDate } from './dates'

// 2026-12-06 05:20 UTC is 2026-12-05 22:20 in Denver (UTC-7): late evening
// local time, when the old UTC slice already reported the next day.
const LATE_EVENING_MST = new Date('2026-12-06T05:20:00Z')

describe('localIsoDate', () => {
  it('reports the local calendar day, not the UTC day', () => {
    expect(localIsoDate(LATE_EVENING_MST, 'America/Denver')).toBe('2026-12-05')
    // The expression this replaced reported the next day for the same instant.
    expect(LATE_EVENING_MST.toISOString().slice(0, 10)).toBe('2026-12-06')
  })

  it('stays on the same day mid-morning', () => {
    expect(localIsoDate(new Date('2026-12-05T16:00:00Z'), 'America/Denver')).toBe('2026-12-05')
  })

  it('pads single-digit months and days', () => {
    expect(localIsoDate(new Date('2027-01-05T18:00:00Z'), 'America/Denver')).toBe('2027-01-05')
  })

  it('defaults to now in the runtime zone', () => {
    expect(localIsoDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
