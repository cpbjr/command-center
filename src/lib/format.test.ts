import { describe, it, expect } from 'vitest'
import {
  daysBetweenDateOnly,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatPhone,
  isDateOnlyOverdue,
} from './format'

describe('formatPhone', () => {
  it('formats a 10-digit US number', () => {
    expect(formatPhone('2089252393')).toBe('(208) 925-2393')
  })

  it('formats an 11-digit number with leading 1 (country code)', () => {
    expect(formatPhone('12089252393')).toBe('(208) 925-2393')
    expect(formatPhone('+1 208 925 2393')).toBe('(208) 925-2393')
  })

  it('strips existing punctuation and reformats', () => {
    expect(formatPhone('208-925-2393')).toBe('(208) 925-2393')
    expect(formatPhone('(208) 925.2393')).toBe('(208) 925-2393')
  })

  it('returns non-standard input unchanged (graceful)', () => {
    expect(formatPhone('12345')).toBe('12345')
    expect(formatPhone('ext. 5')).toBe('ext. 5')
  })

  it('handles empty / nullish input without throwing', () => {
    expect(formatPhone('')).toBe('')
    expect(formatPhone(null)).toBe('')
    expect(formatPhone(undefined)).toBe('')
  })

  it('preserves an extension suffix on a standard number', () => {
    expect(formatPhone('2089252393 x12')).toBe('(208) 925-2393 x12')
  })
})

describe('formatDateOnly', () => {
  it('formats a calendar date without shifting a day in Mountain time', () => {
    expect(formatDateOnly('2026-12-05')).toBe('Dec 5, 2026')
  })

  it('ignores the time part when a value carries one', () => {
    expect(formatDateOnly('2026-12-05T23:00:00Z')).toBe('Dec 5, 2026')
  })

  it('returns blank for null, empty and unparseable values', () => {
    expect(formatDateOnly(null)).toBe('')
    expect(formatDateOnly(undefined)).toBe('')
    expect(formatDateOnly('')).toBe('')
    expect(formatDateOnly('not a date')).toBe('')
  })
})

describe('formatDateTime', () => {
  it('shows a UTC instant in the local Mountain zone', () => {
    // 02:30 UTC on Dec 5 is 7:30 PM on Dec 4 in Denver (MST).
    expect(formatDateTime('2026-12-05T02:30:00Z')).toBe('Dec 4, 2026, 7:30 PM')
  })
})

describe('formatDate', () => {
  it('keeps the existing local date conversion for timestamps', () => {
    expect(formatDate('2026-12-05T02:30:00Z')).toBe('Dec 4, 2026')
  })
})

describe('isDateOnlyOverdue', () => {
  const today = new Date(2026, 11, 5, 12, 0, 0)

  it('is false on the due date itself', () => {
    expect(isDateOnlyOverdue('2026-12-05', today)).toBe(false)
  })

  it('is false later on the due date', () => {
    expect(isDateOnlyOverdue('2026-12-05', new Date(2026, 11, 5, 23, 59, 0))).toBe(false)
  })

  it('is true the day after the date has passed', () => {
    expect(isDateOnlyOverdue('2026-12-04', today)).toBe(true)
  })

  it('never treats a blank or missing date as overdue', () => {
    expect(isDateOnlyOverdue(null, today)).toBe(false)
    expect(isDateOnlyOverdue(undefined, today)).toBe(false)
    expect(isDateOnlyOverdue('', today)).toBe(false)
  })
})

describe('daysBetweenDateOnly', () => {
  const today = new Date(2026, 11, 5, 9, 0, 0)

  it('counts whole days to a future date-only value', () => {
    expect(daysBetweenDateOnly('2026-12-08', today)).toBe(3)
    expect(daysBetweenDateOnly('2026-12-19', today)).toBe(14)
  })

  it('is zero on the day itself, at any hour', () => {
    expect(daysBetweenDateOnly('2026-12-05', new Date(2026, 11, 5, 0, 5, 0))).toBe(0)
    expect(daysBetweenDateOnly('2026-12-05', new Date(2026, 11, 5, 23, 55, 0))).toBe(0)
  })

  it('is negative once the date has passed', () => {
    expect(daysBetweenDateOnly('2026-12-04', today)).toBe(-1)
    expect(daysBetweenDateOnly('2026-04-02', today)).toBe(-247)
  })

  it('returns null for a blank value', () => {
    expect(daysBetweenDateOnly(null, today)).toBeNull()
    expect(daysBetweenDateOnly('', today)).toBeNull()
  })
})
