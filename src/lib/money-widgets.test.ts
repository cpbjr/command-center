import { describe, expect, it } from 'vitest'
import {
  currentMonthName,
  currentMonthStart,
  formatDate,
  formatDays,
  formatHours,
  formatMoney,
  formatMonth,
  formatMonths,
  formatWholeDollars,
  hasCashRunway,
  hasExpenses,
  hasHourlyRate,
  hasMrr,
  hasOverdueInvoices,
  hasPnl,
  hasRevenueByClient,
  sortExpenseRows,
  sortOverdueInvoiceRows,
  sortPnlRows,
  sortRevenueByClientRows,
  sumExpensesForMonth,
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

describe('formatWholeDollars', () => {
  it('rounds half up to the nearest dollar', () => {
    expect(formatWholeDollars(1237.5)).toBe('$1,238')
    expect(formatWholeDollars(1237.49)).toBe('$1,237')
  })

  it('prints a real zero without cents', () => {
    expect(formatWholeDollars(0)).toBe('$0')
  })

  it('keeps the minus sign on a negative figure', () => {
    expect(formatWholeDollars(-100.4)).toBe('-$100')
  })

  it('says No data yet when the value is missing', () => {
    expect(formatWholeDollars(null)).toBe('No data yet')
    expect(formatWholeDollars(undefined)).toBe('No data yet')
    expect(formatWholeDollars('')).toBe('No data yet')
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

describe('expenses this month', () => {
  it('names the current Denver month', () => {
    expect(currentMonthStart(new Date('2026-12-02T12:00:00Z'))).toBe('2026-12-01')
    expect(currentMonthName(new Date('2026-12-02T12:00:00Z'))).toBe('December')
    // 19:00 on Dec 31 in Denver, already New Year's Day in UTC.
    expect(currentMonthStart(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-01')
    expect(currentMonthName(new Date('2027-01-01T02:00:00Z'))).toBe('December')
  })

  it('sums only the current month and keeps the cents', () => {
    const rows = [
      { month: '2026-11-01', category: 'Office', amount: 50 },
      { month: '2026-12-01', category: 'Software', amount: 100 },
      { month: '2026-12-01', category: 'Office', amount: '75.50' },
    ]
    expect(sumExpensesForMonth(rows, '2026-12-01')).toBe(175.5)
  })

  it('is a real zero when other months have rows but this month has none', () => {
    const rows = [
      { month: '2026-10-01', category: 'Office', amount: 75 },
      { month: '2026-11-01', category: 'Software', amount: 100 },
    ]
    expect(sumExpensesForMonth(rows, '2026-12-01')).toBe(0)
    expect(formatMoney(sumExpensesForMonth(rows, '2026-12-01'))).toBe('$0.00')
  })

  it('is a real zero for an empty table', () => {
    expect(sumExpensesForMonth([], '2026-12-01')).toBe(0)
  })

  it('treats a null amount as nothing added', () => {
    const rows = [{ month: '2026-12-01', category: 'Office', amount: null }]
    expect(sumExpensesForMonth(rows, '2026-12-01')).toBe(0)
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

describe('formatMonths', () => {
  it('prints runway as one decimal place of months', () => {
    expect(formatMonths(25)).toBe('25.0 months')
    expect(formatMonths('2.4')).toBe('2.4 months')
  })

  it('says No data yet when there is no runway', () => {
    expect(formatMonths(null)).toBe('No data yet')
    expect(formatMonths(undefined)).toBe('No data yet')
  })
})

describe('formatHours', () => {
  it('prints logged hours to one decimal place', () => {
    expect(formatHours(3.5)).toBe('3.5 hours')
    expect(formatHours('0')).toBe('0.0 hours')
  })

  it('says No data yet when the value is missing', () => {
    expect(formatHours(null)).toBe('No data yet')
  })
})

describe('formatDays', () => {
  it('prints whole days, singular for one', () => {
    expect(formatDays(40)).toBe('40 days')
    expect(formatDays(1)).toBe('1 day')
    expect(formatDays('10')).toBe('10 days')
  })

  it('says No data yet when the value is missing', () => {
    expect(formatDays(null)).toBe('No data yet')
  })
})

describe('formatDate', () => {
  it('prints an ISO date as a short date without a time zone shift', () => {
    expect(formatDate('2026-11-22')).toBe('Nov 22, 2026')
    expect(formatDate('2026-01-01')).toBe('Jan 1, 2026')
  })

  it('says No data yet when the date is missing', () => {
    expect(formatDate(null)).toBe('No data yet')
  })

  it('prints a date-only value as the same calendar day', () => {
    expect(formatDate('2026-12-06')).toBe('Dec 6, 2026')
  })

  it('prints a midnight-UTC stamp as the same calendar day', () => {
    expect(formatDate('2026-12-06T00:00:00Z')).toBe('Dec 6, 2026')
  })

  it('keeps the calendar day for a late-evening stamp', () => {
    // 23:00 UTC on Dec 6 is 16:00 in Denver, still Dec 6. A local-zone format
    // of the instant would be fine here; a UTC format of the instant is what
    // shifts a date-only value, so this pins the day the view meant.
    expect(formatDate('2026-12-06T23:00:00Z')).toBe('Dec 6, 2026')
  })

  it('says No data yet for blank and unparseable input', () => {
    expect(formatDate('')).toBe('No data yet')
    expect(formatDate('not a date')).toBe('No data yet')
  })
})

describe('sortRevenueByClientRows', () => {
  it('puts the largest revenue first and breaks ties by client name', () => {
    const rows = [
      { client_name: 'Beta', revenue: 100 },
      { client_name: 'Alpha', revenue: 300 },
      { client_name: 'Charlie', revenue: 100 },
    ]
    expect(sortRevenueByClientRows(rows).map((row) => row.client_name)).toEqual([
      'Alpha',
      'Beta',
      'Charlie',
    ])
  })
})

describe('sortOverdueInvoiceRows', () => {
  it('puts the oldest due date first and breaks ties by invoice number', () => {
    const rows = [
      { invoice_number: 'INV-000002', client_name: 'A', total: 1, due_date: '2026-11-10', days_overdue: 10 },
      { invoice_number: 'INV-000001', client_name: 'A', total: 1, due_date: '2026-10-01', days_overdue: 50 },
      { invoice_number: 'INV-000003', client_name: 'A', total: 1, due_date: '2026-10-01', days_overdue: 50 },
    ]
    expect(sortOverdueInvoiceRows(rows).map((row) => row.invoice_number)).toEqual([
      'INV-000001',
      'INV-000003',
      'INV-000002',
    ])
  })
})

describe('D4b empty states', () => {
  it('treats one-row views as data only when a row is present', () => {
    expect(hasCashRunway(null)).toBe(false)
    expect(hasCashRunway({ cash: 0, burn_3mo: 0, runway_months: null })).toBe(true)
    expect(hasHourlyRate(null)).toBe(false)
    expect(hasHourlyRate({ revenue: 0, hours: 0, hourly_rate: null })).toBe(true)
  })

  it('treats a zero-row table as empty', () => {
    expect(hasRevenueByClient([])).toBe(false)
    expect(hasOverdueInvoices([])).toBe(false)
  })
})
