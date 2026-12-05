import { describe, expect, it } from 'vitest'
import { RETIRED_TIERS, SERVICE_TIERS, tierLabel } from './tiers'

describe('SERVICE_TIERS', () => {
  it('holds exactly the five plan v3 names, in order', () => {
    expect(SERVICE_TIERS).toEqual([
      'Ring Pine',
      'Ring Pine Plus',
      'Website',
      'GBP & Hosting',
      'TurfSheet',
    ])
  })

  it('holds no price in any stored name', () => {
    for (const tier of SERVICE_TIERS) {
      expect(tier).not.toMatch(/\d|\$/)
    }
  })
})

describe('RETIRED_TIERS', () => {
  it('lists the legacy names that are no longer offered', () => {
    expect(RETIRED_TIERS).toContain('Lazy Ranking')
    expect(RETIRED_TIERS).toContain('Quick Win')
    expect(RETIRED_TIERS).not.toContain('Ring Pine')
  })
})

describe('tierLabel', () => {
  it('returns the plain name for a current tier', () => {
    expect(tierLabel('Ring Pine')).toBe('Ring Pine')
    expect(tierLabel('Website')).toBe('Website')
    expect(tierLabel('TurfSheet')).toBe('TurfSheet')
  })

  it('marks the two rows that already exist as retired, keeping their text', () => {
    expect(tierLabel('Lazy Ranking')).toBe('Lazy Ranking (retired)')
    expect(tierLabel('Quick Win')).toBe('Quick Win (retired)')
  })

  it('marks any other stored legacy value retired', () => {
    expect(tierLabel('Core 30')).toBe('Core 30 (retired)')
    expect(tierLabel('Geographic Expansion')).toBe('Geographic Expansion (retired)')
  })

  it('never invents a price', () => {
    expect(tierLabel('Ring Pine')).not.toMatch(/\d|\$/)
    expect(tierLabel('Lazy Ranking')).not.toMatch(/\d|\$/)
  })

  it('is empty for a missing value', () => {
    expect(tierLabel(null)).toBe('')
    expect(tierLabel(undefined)).toBe('')
    expect(tierLabel('')).toBe('')
  })
})
