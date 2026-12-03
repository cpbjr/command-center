// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the labels, the empty state, and the error line.
const hooks = vi.hoisted(() => ({
  useLeadSources: vi.fn(),
  useSalesCycle: vi.fn(),
  usePipelineValue: vi.fn(),
}))

vi.mock('@/hooks/use-pipeline-widgets', () => hooks)

import LeadSourcesWidget from './LeadSourcesWidget'
import SalesCycleWidget from './SalesCycleWidget'
import PipelineValueWidget from './PipelineValueWidget'
import WidgetBoard from './WidgetBoard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

beforeEach(() => {
  hooks.useLeadSources.mockReset()
  hooks.useSalesCycle.mockReset()
  hooks.usePipelineValue.mockReset()
  hooks.useLeadSources.mockReturnValue(ready([]))
  hooks.useSalesCycle.mockReturnValue(ready(null))
  hooks.usePipelineValue.mockReturnValue(ready([]))
})

afterEach(cleanup)

describe('LeadSourcesWidget', () => {
  const rows = [
    { source: 'Referral', companies: 3, clients: 1 },
    { source: 'Google', companies: 5, clients: 2 },
    { source: 'Flyer', companies: 2, clients: 0 },
  ]

  it('prints the biggest source first with companies, clients and share', () => {
    hooks.useLeadSources.mockReturnValue(ready(rows))
    render(<LeadSourcesWidget />)

    const sourceCells = screen.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(sourceCells).toEqual(['Google', 'Referral', 'Flyer'])
    expect(screen.getByText('40%')).toBeTruthy()
    expect(screen.getByText('33%')).toBeTruthy()
    expect(screen.getAllByText('0%').length).toBe(1)
  })

  it('says No data yet when there are no sources', () => {
    render(<LeadSourcesWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useLeadSources.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<LeadSourcesWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('SalesCycleWidget', () => {
  it('prints the averages and the counts behind them', () => {
    hooks.useSalesCycle.mockReturnValue(
      ready({
        avg_days_to_appointment: 8,
        avg_days_to_client: 12,
        companies_with_appointment: 4,
        companies_to_client: 2,
      }),
    )
    render(<SalesCycleWidget />)

    expect(screen.getByText('8 days')).toBeTruthy()
    expect(screen.getByText('12 days')).toBeTruthy()
    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'First touch to appointment',
      'First touch to client',
      'Companies with an appointment',
      'Companies to client',
    ])
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
  })

  it('says No data yet for a measure with no data instead of zero', () => {
    hooks.useSalesCycle.mockReturnValue(
      ready({
        avg_days_to_appointment: null,
        avg_days_to_client: 12,
        companies_with_appointment: 0,
        companies_to_client: 2,
      }),
    )
    render(<SalesCycleWidget />)

    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByText('0 days')).toBeNull()
    expect(screen.getByText('12 days')).toBeTruthy()
  })

  it('says No data yet when the view returned no row', () => {
    render(<SalesCycleWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useSalesCycle.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<SalesCycleWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('PipelineValueWidget', () => {
  const rows = [
    { stage: 'lead', companies: 3, est_monthly_value: 1000 },
    { stage: 'identified', companies: 2, est_monthly_value: 2250 },
    { stage: 'new_prospect', companies: 1, est_monthly_value: null },
  ]

  it('prints the open stages, the stage totals and a total row', () => {
    hooks.usePipelineValue.mockReturnValue(ready(rows))
    render(<PipelineValueWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Identified',
      'New Prospect',
      'Lead',
      'Total',
    ])
    expect(screen.getByText('$2,250')).toBeTruthy()
    expect(screen.getByText('$1,000')).toBeTruthy()
    expect(screen.getByText('$3,250')).toBeTruthy()
    expect(screen.getByText('No data yet')).toBeTruthy()
    // Identified 2 + new prospect 1 + lead 3.
    expect(screen.getByText('6')).toBeTruthy()
  })

  it('prints every stage and the total as whole dollars, rounding half up', () => {
    hooks.usePipelineValue.mockReturnValue(
      ready([
        { stage: 'lead', companies: 3, est_monthly_value: 1000.49 },
        { stage: 'identified', companies: 2, est_monthly_value: 2250.5 },
      ]),
    )
    render(<PipelineValueWidget />)

    expect(screen.getByText('$1,000')).toBeTruthy()
    expect(screen.getByText('$2,251')).toBeTruthy()
    // 1000.49 + 2250.5 = 3250.99, rounded once for the total row.
    expect(screen.getByText('$3,251')).toBeTruthy()
    expect(screen.queryByText('$2,250.50')).toBeNull()
    expect(screen.queryByText('$1,000.49')).toBeNull()
  })

  it('says No data yet when every stage estimate is null', () => {
    hooks.usePipelineValue.mockReturnValue(
      ready(rows.map((row) => ({ ...row, est_monthly_value: null }))),
    )
    render(<PipelineValueWidget />)

    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('$0')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.usePipelineValue.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<PipelineValueWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('registry wiring', () => {
  it('renders the three pipeline bodies inside their board cards', async () => {
    hooks.useLeadSources.mockReturnValue(
      ready([{ source: 'Referral', companies: 3, clients: 1 }]),
    )
    hooks.useSalesCycle.mockReturnValue(
      ready({
        avg_days_to_appointment: 8,
        avg_days_to_client: 12,
        companies_with_appointment: 4,
        companies_to_client: 2,
      }),
    )
    hooks.usePipelineValue.mockReturnValue(
      ready([{ stage: 'lead', companies: 3, est_monthly_value: 1000 }]),
    )

    render(
      <WidgetBoard
        board={[
          { key: 'lead_sources', title: 'Lead sources', state: 'shown', position: 0 },
          { key: 'sales_cycle', title: 'Sales cycle', state: 'shown', position: 1 },
          { key: 'pipeline_value', title: 'Pipeline value', state: 'shown', position: 2 },
        ]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The bodies are lazy imports, so they appear after the first paint.
    for (const key of ['lead_sources', 'sales_cycle', 'pipeline_value']) {
      await waitFor(() =>
        expect(document.querySelector(`article[data-widget="${key}"] table`)).toBeTruthy(),
      )
    }

    expect(document.querySelector('article[data-widget="lead_sources"]')?.textContent).toContain(
      '33%',
    )
    expect(document.querySelector('article[data-widget="sales_cycle"]')?.textContent).toContain(
      '12 days',
    )
    expect(
      document.querySelector('article[data-widget="pipeline_value"]')?.textContent,
    ).toContain('$1,000')
  })
})
