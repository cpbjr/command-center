// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the labels, the empty state, and the error line.
const hooks = vi.hoisted(() => ({
  usePnl: vi.fn(),
  useExpenses: vi.fn(),
  useMrr: vi.fn(),
}))

vi.mock('@/hooks/use-money-widgets', () => hooks)

import PnlWidget from './PnlWidget'
import ExpensesWidget from './ExpensesWidget'
import MrrWidget from './MrrWidget'
import WidgetBoard from './WidgetBoard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

beforeEach(() => {
  hooks.usePnl.mockReset()
  hooks.useExpenses.mockReset()
  hooks.useMrr.mockReset()
  hooks.usePnl.mockReturnValue(ready([]))
  hooks.useExpenses.mockReturnValue(ready([]))
  hooks.useMrr.mockReturnValue(ready(null))
})

afterEach(cleanup)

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
    expect(screen.getByText('-$75.00')).toBeTruthy()
    expect(screen.getByText('$400.00')).toBeTruthy()
    expect(screen.getByText('$250.00')).toBeTruthy()
    // March revenue is a real 0, so it prints as money, not as the empty state.
    expect(screen.getAllByText('$0.00').length).toBe(1)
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
    { month: '2026-01-01', category: 'Software', amount: 100 },
    { month: '2026-03-01', category: 'Office', amount: 75 },
    { month: '2026-01-01', category: 'Office', amount: 50 },
  ]

  it('prints month and category rows newest first, category sorted inside a month', () => {
    hooks.useExpenses.mockReturnValue(ready(rows))
    render(<ExpensesWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Mar 2026',
      'Jan 2026',
      'Jan 2026',
    ])
    expect(screen.getByText('$75.00')).toBeTruthy()
    expect(screen.getByText('$50.00')).toBeTruthy()
    expect(screen.getByText('$100.00')).toBeTruthy()
    expect(screen.getAllByText('Office').length).toBe(2)
  })

  it('says No data yet when there are no expense rows', () => {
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
  it('shows a real zero as money, not as the empty state', () => {
    hooks.useMrr.mockReturnValue(ready({ mrr: 0 }))
    render(<MrrWidget />)

    expect(screen.getByText('$0.00')).toBeTruthy()
    expect(screen.queryByText('No data yet')).toBeNull()
  })

  it('prints a real sum', () => {
    hooks.useMrr.mockReturnValue(ready({ mrr: 750 }))
    render(<MrrWidget />)
    expect(screen.getByText('$750.00')).toBeTruthy()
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

describe('registry wiring', () => {
  it('renders the three money bodies inside their board cards', async () => {
    hooks.usePnl.mockReturnValue(
      ready([
        { month: '2026-03-01', revenue: 0, expenses: 75, net: -75, owed_to_owner: 75 },
      ]),
    )
    hooks.useExpenses.mockReturnValue(
      ready([{ month: '2026-03-01', category: 'Office', amount: 75 }]),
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
      expect(document.querySelector('article[data-widget="expenses"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="mrr"]')?.textContent).toContain('$0.00'),
    )

    expect(document.querySelector('article[data-widget="pnl"]')?.textContent).toContain('-$75.00')
    expect(document.querySelector('article[data-widget="expenses"]')?.textContent).toContain(
      'Office',
    )
  })
})
