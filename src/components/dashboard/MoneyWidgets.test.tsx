// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the labels, the empty state, and the error line.
const hooks = vi.hoisted(() => ({
  usePnl: vi.fn(),
  useExpenses: vi.fn(),
  useMrr: vi.fn(),
  useCashRunway: vi.fn(),
  useRevenueByClient: vi.fn(),
  useHourlyRate: vi.fn(),
  useOverdueInvoices: vi.fn(),
}))

vi.mock('@/hooks/use-money-widgets', () => hooks)

import PnlWidget from './PnlWidget'
import ExpensesWidget from './ExpensesWidget'
import MrrWidget from './MrrWidget'
import CashRunwayWidget from './CashRunwayWidget'
import RevenueByClientWidget from './RevenueByClientWidget'
import HourlyRateWidget from './HourlyRateWidget'
import OverdueInvoicesWidget from './OverdueInvoicesWidget'
import WidgetBoard from './WidgetBoard'
import { currentMonthStart } from '@/lib/money-widgets'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

beforeEach(() => {
  hooks.usePnl.mockReset()
  hooks.useExpenses.mockReset()
  hooks.useMrr.mockReset()
  hooks.useCashRunway.mockReset()
  hooks.useRevenueByClient.mockReset()
  hooks.useHourlyRate.mockReset()
  hooks.useOverdueInvoices.mockReset()
  hooks.usePnl.mockReturnValue(ready([]))
  hooks.useExpenses.mockReturnValue(ready([]))
  hooks.useMrr.mockReturnValue(ready(null))
  hooks.useCashRunway.mockReturnValue(ready(null))
  hooks.useRevenueByClient.mockReturnValue(ready([]))
  hooks.useHourlyRate.mockReturnValue(ready(null))
  hooks.useOverdueInvoices.mockReturnValue(ready([]))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('PnlWidget', () => {
  const rows = [
    { month: '2026-01-01', revenue: 400, expenses: 150, net: 250, owed_to_owner: 150 },
    { month: '2026-03-01', revenue: 0, expenses: 75, net: -75, owed_to_owner: 75 },
  ]

  it('prints month rows newest first with a plain negative net', () => {
    hooks.usePnl.mockReturnValue(ready(rows))
    render(<PnlWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Mar 2026',
      'Jan 2026',
    ])
    expect(screen.getByText('-$75')).toBeTruthy()
    expect(screen.getByText('$400')).toBeTruthy()
    expect(screen.getByText('$250')).toBeTruthy()
    // March revenue is a real 0, so it prints as money, not as the empty state.
    expect(screen.getAllByText('$0').length).toBe(1)
    expect(screen.queryByText('$0.00')).toBeNull()
  })

  it('rounds a half dollar up on every money cell', () => {
    hooks.usePnl.mockReturnValue(
      ready([
        {
          month: '2026-03-01',
          revenue: 400.5,
          expenses: 150.5,
          net: 250.5,
          owed_to_owner: 75.5,
        },
      ]),
    )
    render(<PnlWidget />)

    expect(screen.getByText('$401')).toBeTruthy()
    expect(screen.getByText('$151')).toBeTruthy()
    expect(screen.getByText('$251')).toBeTruthy()
    expect(screen.getByText('$76')).toBeTruthy()
    expect(screen.queryByText('$400.50')).toBeNull()
  })

  it('says No data yet when there are no months with activity', () => {
    render(<PnlWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.usePnl.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<PnlWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('ExpensesWidget', () => {
  const rows = [
    { month: '2026-11-01', category: 'Office', amount: 50 },
    { month: '2026-12-01', category: 'Software', amount: 100 },
    { month: '2026-12-01', category: 'Office', amount: 75.5 },
  ]

  it('shows this month summed total with the month name and no table', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-02T12:00:00-07:00'))
    hooks.useExpenses.mockReturnValue(ready(rows))
    render(<ExpensesWidget />)

    expect(screen.getByText('$176')).toBeTruthy()
    expect(screen.getByText('December')).toBeTruthy()
    expect(screen.queryByText('$175.50')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    // The category table is gone, so no category name leaks into the card.
    expect(screen.queryByText('Office')).toBeNull()
    expect(screen.queryByText('Software')).toBeNull()
    vi.useRealTimers()
  })

  it('prints a real $0 when other months have rows but this month has none', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-02T12:00:00-07:00'))
    hooks.useExpenses.mockReturnValue(ready([{ month: '2026-11-01', category: 'Office', amount: 50 }]))
    render(<ExpensesWidget />)

    expect(screen.getByText('$0')).toBeTruthy()
    expect(screen.queryByText('$0.00')).toBeNull()
    expect(screen.getByText('December')).toBeTruthy()
    expect(screen.queryByText('No data yet')).toBeNull()
    vi.useRealTimers()
  })

  it('says No data yet when the view returned no rows', () => {
    render(<ExpensesWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useExpenses.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<ExpensesWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('MrrWidget', () => {
  it('shows a real zero as a whole dollar, not as the empty state', () => {
    hooks.useMrr.mockReturnValue(ready({ mrr: 0 }))
    render(<MrrWidget />)

    expect(screen.getByText('$0')).toBeTruthy()
    expect(screen.queryByText('$0.00')).toBeNull()
    expect(screen.queryByText('No data yet')).toBeNull()
  })

  it('prints a real sum without cents', () => {
    hooks.useMrr.mockReturnValue(ready({ mrr: 750 }))
    render(<MrrWidget />)
    expect(screen.getByText('$750')).toBeTruthy()
  })

  it('prints the figure only, with no caption', () => {
    hooks.useMrr.mockReturnValue(ready({ mrr: 750 }))
    render(<MrrWidget />)
    expect(screen.queryByText('Active contracts, per month')).toBeNull()
  })

  it('says No data yet when the view returned no row', () => {
    render(<MrrWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
  })

  it('shows the error line when the read fails', () => {
    hooks.useMrr.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<MrrWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('CashRunwayWidget', () => {
  it('prints cash, the three-month burn and the runway in months', () => {
    hooks.useCashRunway.mockReturnValue(ready({ cash: 5000, burn_3mo: 200, runway_months: 25 }))
    render(<CashRunwayWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Cash',
      'Burn (3 months)',
      'Runway',
    ])
    expect(screen.getByText('$5,000')).toBeTruthy()
    expect(screen.getByText('$200')).toBeTruthy()
    expect(screen.getByText('25.0 months')).toBeTruthy()
  })

  it('rounds cash and burn up with no cents', () => {
    hooks.useCashRunway.mockReturnValue(ready({ cash: 5000.5, burn_3mo: 200.5, runway_months: 25 }))
    render(<CashRunwayWidget />)

    expect(screen.getByText('$5,001')).toBeTruthy()
    expect(screen.getByText('$201')).toBeTruthy()
    expect(screen.queryByText('$5,000.50')).toBeNull()
  })

  it('says No data yet for a null runway but keeps cash and burn', () => {
    hooks.useCashRunway.mockReturnValue(ready({ cash: 5000, burn_3mo: 0, runway_months: null }))
    render(<CashRunwayWidget />)

    expect(screen.getByText('$5,000')).toBeTruthy()
    expect(screen.getByText('No data yet')).toBeTruthy()
  })

  it('says No data yet when the view returned no row', () => {
    render(<CashRunwayWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useCashRunway.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<CashRunwayWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('RevenueByClientWidget', () => {
  const rows = [
    { client_name: 'Beta', revenue: 100 },
    { client_name: 'Alpha', revenue: 300 },
  ]

  it('prints clients largest revenue first', () => {
    hooks.useRevenueByClient.mockReturnValue(ready(rows))
    render(<RevenueByClientWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Alpha',
      'Beta',
    ])
    expect(screen.getByText('$300')).toBeTruthy()
    expect(screen.getByText('$100')).toBeTruthy()
  })

  it('rounds a half dollar up for each client total', () => {
    hooks.useRevenueByClient.mockReturnValue(ready([{ client_name: 'Alpha', revenue: 100.5 }]))
    render(<RevenueByClientWidget />)

    expect(screen.getByText('$101')).toBeTruthy()
    expect(screen.queryByText('$100.50')).toBeNull()
  })

  it('says No data yet when no client has revenue', () => {
    render(<RevenueByClientWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useRevenueByClient.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<RevenueByClientWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('HourlyRateWidget', () => {
  it('prints the rate only, with no revenue and hours sentence', () => {
    hooks.useHourlyRate.mockReturnValue(ready({ revenue: 1500, hours: 3.5, hourly_rate: 428.57 }))
    render(<HourlyRateWidget />)

    expect(screen.getByText('$429')).toBeTruthy()
    expect(screen.queryByText('$1,500.00')).toBeNull()
    expect(screen.queryByText('3.5 hours')).toBeNull()
  })

  it('rounds a half-dollar rate up', () => {
    hooks.useHourlyRate.mockReturnValue(ready({ revenue: 1500, hours: 3.5, hourly_rate: 428.5 }))
    render(<HourlyRateWidget />)

    expect(screen.getByText('$429')).toBeTruthy()
    expect(screen.queryByText('$428.50')).toBeNull()
  })

  it('says No data yet for the rate when there are no hours', () => {
    hooks.useHourlyRate.mockReturnValue(ready({ revenue: 1500, hours: 0, hourly_rate: null }))
    render(<HourlyRateWidget />)

    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByText('0.0 hours')).toBeNull()
  })

  it('says No data yet when the view returned no row', () => {
    render(<HourlyRateWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
  })

  it('shows the error line when the read fails', () => {
    hooks.useHourlyRate.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<HourlyRateWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('OverdueInvoicesWidget', () => {
  const rows = [
    {
      invoice_number: 'INV-000001',
      client_name: 'A Dog Zen Salon',
      total: 300,
      due_date: '2026-10-01',
      days_overdue: 50,
    },
    {
      invoice_number: 'INV-000002',
      client_name: 'A Dog Zen Salon',
      total: 150,
      due_date: '2026-11-10',
      days_overdue: 10,
    },
  ]

  it('prints the oldest invoice first with total and days overdue', () => {
    hooks.useOverdueInvoices.mockReturnValue(ready(rows))
    render(<OverdueInvoicesWidget />)

    const headers = screen.getAllByRole('rowheader').map((cell) => cell.textContent ?? '')
    expect(headers).toHaveLength(2)
    expect(headers[0]).toContain('INV-000001')
    expect(headers[1]).toContain('INV-000002')
    expect(screen.getByText('Oct 1, 2026')).toBeTruthy()
    expect(screen.getByText('$300')).toBeTruthy()
    expect(screen.getByText('50 days')).toBeTruthy()
  })

  it('prints a date-only due date as its own calendar day', () => {
    hooks.useOverdueInvoices.mockReturnValue(
      ready([
        {
          invoice_number: 'INV-000003',
          client_name: 'A Dog Zen Salon',
          total: 300,
          due_date: '2026-12-06',
          days_overdue: 3,
        },
      ]),
    )
    render(<OverdueInvoicesWidget />)

    expect(screen.getByText('Dec 6, 2026')).toBeTruthy()
    expect(screen.queryByText('Dec 5, 2026')).toBeNull()
    expect(screen.queryByText('Dec 7, 2026')).toBeNull()
  })

  it('rounds a half-dollar invoice total up', () => {
    hooks.useOverdueInvoices.mockReturnValue(ready([{ ...rows[0], total: 300.5 }]))
    render(<OverdueInvoicesWidget />)

    expect(screen.getByText('$301')).toBeTruthy()
    expect(screen.queryByText('$300.50')).toBeNull()
  })

  it('says No data yet when no invoice is overdue', () => {
    render(<OverdueInvoicesWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useOverdueInvoices.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<OverdueInvoicesWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('registry wiring', () => {
  it('renders the three money bodies inside their board cards', async () => {
    hooks.usePnl.mockReturnValue(
      ready([
        { month: '2026-03-01', revenue: 0, expenses: 75, net: -75, owed_to_owner: 75 },
      ]),
    )
    hooks.useExpenses.mockReturnValue(
      ready([{ month: currentMonthStart(), category: 'Office', amount: 75 }]),
    )
    hooks.useMrr.mockReturnValue(ready({ mrr: 0 }))

    render(
      <WidgetBoard
        board={[
          { key: 'pnl', title: 'Profit and loss', state: 'shown', position: 0 },
          { key: 'expenses', title: 'Expenses', state: 'shown', position: 1 },
          { key: 'mrr', title: 'Monthly recurring revenue', state: 'shown', position: 2 },
        ]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The bodies are lazy imports, so they appear after the first paint.
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="pnl"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(
        document.querySelector('article[data-widget="expenses"]')?.textContent,
      ).toContain('$75'),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="mrr"]')?.textContent).toContain('$0'),
    )

    expect(document.querySelector('article[data-widget="pnl"]')?.textContent).toContain('-$75')
    const expenses = document.querySelector('article[data-widget="expenses"]')
    expect(expenses?.querySelector('table')).toBeNull()
    expect(expenses?.textContent).not.toContain('Office')
  })

  it('renders the four D4b bodies inside their board cards', async () => {
    hooks.useCashRunway.mockReturnValue(
      ready({ cash: 5000, burn_3mo: 200, runway_months: 25 }),
    )
    hooks.useRevenueByClient.mockReturnValue(
      ready([{ client_name: 'A Dog Zen Salon', revenue: 1000 }]),
    )
    hooks.useHourlyRate.mockReturnValue(
      ready({ revenue: 1500, hours: 3.5, hourly_rate: 428.57 }),
    )
    hooks.useOverdueInvoices.mockReturnValue(
      ready([
        {
          invoice_number: 'INV-000001',
          client_name: 'A Dog Zen Salon',
          total: 300,
          due_date: '2026-10-01',
          days_overdue: 50,
        },
      ]),
    )

    render(
      <WidgetBoard
        board={[
          { key: 'cash_runway', title: 'Cash and runway', state: 'shown', position: 0 },
          { key: 'revenue_by_client', title: 'Revenue by client', state: 'shown', position: 1 },
          { key: 'hourly_rate', title: 'Hourly rate', state: 'shown', position: 2 },
          { key: 'overdue_invoices', title: 'Overdue invoices', state: 'shown', position: 3 },
        ]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The bodies are lazy imports, so they appear after the first paint.
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="cash_runway"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(
        document.querySelector('article[data-widget="revenue_by_client"] table'),
      ).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="hourly_rate"]')?.textContent).toContain(
        '$429',
      ),
    )
    await waitFor(() =>
      expect(
        document.querySelector('article[data-widget="overdue_invoices"] table'),
      ).toBeTruthy(),
    )

    expect(document.querySelector('article[data-widget="cash_runway"]')?.textContent).toContain(
      '25.0 months',
    )
    expect(
      document.querySelector('article[data-widget="overdue_invoices"]')?.textContent,
    ).toContain('INV-000001')
  })
})
