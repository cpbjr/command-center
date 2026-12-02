import { describe, expect, it } from 'vitest'
import {
  formatMoney,
  formatMonth,
  hasExpenses,
  hasMrr,
  hasPnl,
  sortExpenseRows,
  sortPnlRows,
} from './money-widgets'

describe('formatMonth', () => {
  it('prints the first of a month as a short month and year', () => {
    expect(formatMonth('2026-01-01')).toBe('Jan 2026')
    expect(formatMonth('2026-11-01')).toBe('Nov 2026')
  })

  it('returns the raw value when it is not a date', () => {
    expect(formatMonth('not-a-month')).toBe('not-a-month')
    expect(formatMonth(null)).toBe('')
  })
})

describe('formatMoney', () => {
  it('prints a real zero as money, never as the empty state', () => {
    expect(formatMoney(0)).toBe('$0.00')
    expect(formatMoney('0')).toBe('$0.00')
  })

  it('prints a negative net plainly', () => {
    expect(formatMoney(-100)).toBe('-$100.00')
    expect(formatMoney(-75.5)).toBe('-$75.50')
  })

  it('keeps cents', () => {
    expect(formatMoney(1237.1)).toBe('$1,237.10')
    expect(formatMoney('180.62')).toBe('$180.62')
  })

  it('says No data yet when the value is missing', () => {
    expect(formatMoney(null)).toBe('No data yet')
    expect(formatMoney(undefined)).toBe('No data yet')
    expect(formatMoney('')).toBe('No data yet')
  })
})

describe('sortPnlRows', () => {
  it('puts the newest month first', () => {
    const rows = [
      { month: '2026-01-01', revenue: 1, expenses: 1, net: 0, owed_to_owner: 1 },
      { month: '2026-03-01', revenue: 1, expenses: 1, net: 0, owed_to_owner: 1 },
      { month: '2026-02-01', revenue: 1, expenses: 1, net: 0, owed_to_owner: 1 },
    ]
    expect(sortPnlRows(rows).map((row) => row.month)).toEqual([
      '2026-03-01',
      '2026-02-01',
      '2026-01-01',
    ])
  })
})

describe('sortExpenseRows', () => {
  it('puts the newest month first and categories in name order inside a month', () => {
    const rows = [
      { month: '2026-01-01', category: 'Software', amount: 100 },
      { month: '2026-03-01', category: 'Office', amount: 75 },
      { month: '2026-01-01', category: 'Office', amount: 50 },
      { month: '2026-02-01', category: 'Software', amount: 200 },
    ]
    expect(sortExpenseRows(rows).map((row) => `${row.month} ${row.category}`)).toEqual([
      '2026-03-01 Office',
      '2026-02-01 Software',
      '2026-01-01 Office',
      '2026-01-01 Software',
    ])
  })
})

describe('empty states', () => {
  it('treats a zero-row table as empty and a zero MRR as data', () => {
    expect(hasPnl([])).toBe(false)
    expect(hasExpenses([])).toBe(false)
    expect(hasMrr(null)).toBe(false)
    expect(hasMrr({ mrr: 0 })).toBe(true)
  })
})
