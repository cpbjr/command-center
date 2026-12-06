// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// query returns: the table it shows, the controls it exposes, the empty line.
const hooks = vi.hoisted(() => ({
  useStageBoard: vi.fn(),
  useStageMovement: vi.fn(),
  useQuietLeads: vi.fn(),
}))

vi.mock('@/hooks/use-crm-widgets', () => hooks)

import StageBoardWidget from './StageBoardWidget'
import StageMovementWidget from './StageMovementWidget'
import QuietLeadsWidget from './QuietLeadsWidget'
import WidgetBoard from './WidgetBoard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

beforeEach(() => {
  hooks.useStageBoard.mockReset()
  hooks.useStageMovement.mockReset()
  hooks.useQuietLeads.mockReset()
  hooks.useStageBoard.mockReturnValue(ready([]))
  hooks.useStageMovement.mockReturnValue(ready([]))
  hooks.useQuietLeads.mockReturnValue(ready([]))
})

afterEach(cleanup)

describe('StageBoardWidget', () => {
  it('renders a stage table with the counts and the total', () => {
    hooks.useStageBoard.mockReturnValue(
      ready([
        { stage: 'client', company_count: 1 },
        { stage: 'lead', company_count: 4 },
      ]),
    )
    render(<StageBoardWidget />)

    const rows = screen.getAllByRole('row')
    // header, lead, client, total
    expect(rows).toHaveLength(4)
    expect(screen.getByRole('rowheader', { name: 'Lead' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: 'Client' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: 'Total' })).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('5')).toBeTruthy()
  })

  it('says No data yet when the view is empty', () => {
    render(<StageBoardWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('says loading and then the error, never a fake total', () => {
    hooks.useStageBoard.mockReturnValue({ data: undefined, isLoading: true, error: null })
    const { rerender } = render(<StageBoardWidget />)
    expect(screen.getByText('Loading...')).toBeTruthy()

    hooks.useStageBoard.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('nope'),
    })
    rerender(<StageBoardWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('StageMovementWidget', () => {
  const rows = [
    {
      business_id: 'b1',
      business_name: 'Quiet Forty',
      from_stage: 'new_prospect',
      to_stage: 'lead',
      changed_at: '2026-12-02T15:00:00Z',
    },
    {
      business_id: 'b2',
      business_name: 'Fresh Start',
      from_stage: null,
      to_stage: 'identified',
      changed_at: '2026-12-01T15:00:00Z',
    },
  ]

  it('asks for the week by default and renders the moves as text', () => {
    hooks.useStageMovement.mockReturnValue(ready(rows))
    render(<StageMovementWidget />)

    expect(hooks.useStageMovement).toHaveBeenCalledWith('week')
    expect(screen.getByRole('button', { name: 'This week' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(screen.getByText('Quiet Forty')).toBeTruthy()
    expect(screen.getByText('New Prospect to Lead')).toBeTruthy()
    expect(screen.getByText('Start to Identified')).toBeTruthy()
    expect(screen.getAllByText('Dec 2')).toHaveLength(1)
  })

  it('switches to the month window when the month button is pressed', () => {
    render(<StageMovementWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'This month' }))
    expect(hooks.useStageMovement).toHaveBeenLastCalledWith('month')
    expect(screen.getByRole('button', { name: 'This month' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('says No data yet when no moves fall inside the window', () => {
    render(<StageMovementWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
  })
})

describe('QuietLeadsWidget', () => {
  const rows = [
    {
      business_id: 'q1',
      business_name: 'Quiet Forty',
      stage: 'lead',
      last_touch: '2026-10-24T15:00:00Z',
      days_quiet: 40,
    },
    {
      business_id: 'q2',
      business_name: 'Never Touched',
      stage: 'new_prospect',
      last_touch: null,
      days_quiet: null,
    },
  ]

  it('asks for 14 days by default and shows the quiet counts', () => {
    hooks.useQuietLeads.mockReturnValue(ready(rows))
    render(<QuietLeadsWidget />)

    expect(hooks.useQuietLeads).toHaveBeenCalledWith(14)
    expect(screen.getByRole('button', { name: '14 days' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(screen.getByText('Quiet Forty')).toBeTruthy()
    expect(screen.getByText('40 days')).toBeTruthy()
    expect(screen.getByText('New Prospect')).toBeTruthy()
    expect(screen.getByText('No touch')).toBeTruthy()
    expect(screen.getByText('None')).toBeTruthy()
  })

  it('asks again when the day count changes', () => {
    render(<QuietLeadsWidget />)

    fireEvent.click(screen.getByRole('button', { name: '30 days' }))
    expect(hooks.useQuietLeads).toHaveBeenLastCalledWith(30)
    expect(screen.getByRole('button', { name: '30 days' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('says No data yet when every open lead has a recent touch', () => {
    render(<QuietLeadsWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
  })

  it('opens the lead sheet from a business name when it has a handler', () => {
    hooks.useQuietLeads.mockReturnValue(ready(rows))
    const onOpenBusiness = vi.fn()
    render(<QuietLeadsWidget onOpenBusiness={onOpenBusiness} />)

    fireEvent.click(screen.getByRole('button', { name: 'Quiet Forty' }))

    expect(onOpenBusiness).toHaveBeenCalledWith('q1')
  })

  it('keeps the name plain text with no handler, never a dead button', () => {
    hooks.useQuietLeads.mockReturnValue(ready(rows))
    render(<QuietLeadsWidget />)

    expect(screen.queryByRole('button', { name: 'Quiet Forty' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Never Touched' })).toBeNull()
    expect(screen.getByRole('rowheader', { name: 'Quiet Forty' })).toBeTruthy()
  })

  it('keeps the name cell a row header when the name is a button', () => {
    hooks.useQuietLeads.mockReturnValue(ready(rows))
    render(<QuietLeadsWidget onOpenBusiness={vi.fn()} />)

    const header = screen.getByRole('rowheader', { name: 'Quiet Forty' })
    expect(header.tagName).toBe('TH')
    expect(header.getAttribute('scope')).toBe('row')
  })
})

describe('QuietLeadsWidget row limit', () => {
  const many = Array.from({ length: 11 }, (_, i) => ({
    business_id: `many-${i}`,
    business_name: `Quiet Co ${i + 1}`,
    stage: 'lead',
    last_touch: '2026-10-24T15:00:00Z',
    days_quiet: 40 + i,
  }))

  it('renders ten rows and a Show all button when there are eleven', () => {
    hooks.useQuietLeads.mockReturnValue(ready(many))
    render(<QuietLeadsWidget />)

    expect(screen.getAllByRole('rowheader')).toHaveLength(10)
    expect(screen.queryByText('Quiet Co 11')).toBeNull()
    expect(screen.getByRole('button', { name: 'Show all 11' })).toBeTruthy()
  })

  it('expands to every row and collapses again', () => {
    hooks.useQuietLeads.mockReturnValue(ready(many))
    render(<QuietLeadsWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Show all 11' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(11)
    expect(screen.getByText('Quiet Co 11')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show fewer' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Show all 11' })).toBeTruthy()
  })

  it('shows no button when there are exactly ten rows', () => {
    hooks.useQuietLeads.mockReturnValue(ready(many.slice(0, 10)))
    render(<QuietLeadsWidget />)

    expect(screen.getAllByRole('rowheader')).toHaveLength(10)
    expect(screen.queryByRole('button', { name: /Show all|Show fewer/ })).toBeNull()
  })

  it('collapses back to ten when the day range changes', () => {
    hooks.useQuietLeads.mockReturnValue(ready(many))
    render(<QuietLeadsWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Show all 11' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(11)

    fireEvent.click(screen.getByRole('button', { name: '30 days' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Show all 11' })).toBeTruthy()
  })
})

describe('registry wiring', () => {
  it('renders the stage board body inside its board card', async () => {
    hooks.useStageBoard.mockReturnValue(ready([{ stage: 'lead', company_count: 3 }]))

    render(
      <WidgetBoard
        board={[{ key: 'stage_board', title: 'Stage board', state: 'shown', position: 0 }]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The body is a lazy import, so it appears after the first paint.
    await waitFor(() => expect(screen.getByRole('rowheader', { name: 'Lead' })).toBeTruthy())
    const card = document.querySelector('article[data-widget="stage_board"]')
    expect(card).toBeTruthy()
    expect(card?.querySelector('table')).toBeTruthy()
    expect(card?.textContent).toContain('Stage Board')
    expect(card?.textContent).toContain('3')
  })
})
