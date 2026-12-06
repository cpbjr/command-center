// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The quiet leads read, the stage move and the note write are all replaced.
// What is left is the card: its cap, its rows, its confirm and its empty and
// failed lines.
const hooks = vi.hoisted(() => ({
  useQuietLeads: vi.fn(),
  useMoveToStage: vi.fn(),
  useAddActivity: vi.fn(),
}))

vi.mock('@/hooks/use-crm-widgets', () => ({ useQuietLeads: hooks.useQuietLeads }))
vi.mock('@/hooks/use-businesses', () => ({ useMoveToStage: hooks.useMoveToStage }))
vi.mock('@/hooks/use-activity', () => ({ useAddActivity: hooks.useAddActivity }))

import GoneQuietCard, { GHOSTED_NOTE } from './GoneQuietCard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

function row(n: number, stage = 'lead') {
  return {
    business_id: `b${n}`,
    business_name: `Business ${n}`,
    stage,
    last_touch: '2026-03-09T12:00:00Z',
    days_quiet: 300 - n,
  }
}

const twelveRows = Array.from({ length: 12 }, (_, index) => row(index + 1))

function renderCard(onOpenLead: (id: string) => void = () => {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const view = render(
    <QueryClientProvider client={client}>
      <GoneQuietCard onOpenLead={onOpenLead} />
    </QueryClientProvider>,
  )
  return { ...view, client, invalidate }
}

const moveAsync = vi.fn()
const activityAsync = vi.fn()

beforeEach(() => {
  hooks.useQuietLeads.mockReset()
  hooks.useMoveToStage.mockReset()
  hooks.useAddActivity.mockReset()
  moveAsync.mockReset()
  activityAsync.mockReset()
  moveAsync.mockResolvedValue(undefined)
  activityAsync.mockResolvedValue({ id: 1 })
  hooks.useQuietLeads.mockReturnValue(ready(twelveRows))
  hooks.useMoveToStage.mockReturnValue({ mutateAsync: moveAsync, isPending: false })
  hooks.useAddActivity.mockReturnValue({ mutateAsync: activityAsync, isPending: false })
})

afterEach(cleanup)

describe('Gone quiet rows', () => {
  it('asks the quiet leads function for the fourteen day window', () => {
    renderCard()

    expect(hooks.useQuietLeads).toHaveBeenCalledWith(14)
  })

  it('prints ten rows at rest and shows all twelve on request', () => {
    renderCard()

    expect(screen.getAllByRole('listitem')).toHaveLength(10)

    fireEvent.click(screen.getByRole('button', { name: 'Show all 12' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(12)

    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
  })

  it('shows the business, the quiet days and the stage on each row', () => {
    renderCard()

    const first = screen.getAllByRole('listitem')[0]
    expect(within(first).getByRole('button', { name: 'Business 1' })).toBeTruthy()
    expect(within(first).getByText('299 days quiet')).toBeTruthy()
    expect(within(first).getByText('Lead')).toBeTruthy()
  })

  it('opens the lead sheet from the business name', () => {
    const onOpenLead = vi.fn()
    renderCard(onOpenLead)

    fireEvent.click(screen.getByRole('button', { name: 'Business 2' }))

    expect(onOpenLead).toHaveBeenCalledWith('b2')
  })

  it('renders the function result as given, with no stage filter of its own', () => {
    hooks.useQuietLeads.mockReturnValue(ready([row(1), row(2, 'new_prospect')]))
    renderCard()

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Business 2' })).toBeTruthy()
  })

  it('says No leads gone quiet when the list is empty', () => {
    hooks.useQuietLeads.mockReturnValue(ready([]))
    renderCard()

    expect(screen.getByText('No leads gone quiet')).toBeTruthy()
  })

  it('reads Could not load when the read fails', () => {
    hooks.useQuietLeads.mockReturnValue({ data: undefined, isLoading: false, error: new Error('x') })
    renderCard()

    expect(screen.getByText('Could not load')).toBeTruthy()
  })
})

describe('Ghosted', () => {
  it('asks before it moves anything, and Cancel changes nothing', () => {
    renderCard()

    const first = screen.getAllByRole('listitem')[0]
    fireEvent.click(within(first).getByRole('button', { name: 'Ghosted' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Move Business 1 to Dropped?')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(moveAsync).not.toHaveBeenCalled()
    expect(activityAsync).not.toHaveBeenCalled()
  })

  it('moves the business to Dropped, logs the note, refreshes and drops the row', async () => {
    const { invalidate, rerender, client } = renderCard()

    const first = screen.getAllByRole('listitem')[0]
    fireEvent.click(within(first).getByRole('button', { name: 'Ghosted' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))

    await waitFor(() => expect(moveAsync).toHaveBeenCalledWith({ id: 'b1', stage: 'dropped' }))
    expect(activityAsync).toHaveBeenCalledWith({
      business_id: 'b1',
      type: 'note',
      summary: GHOSTED_NOTE,
    })
    expect(GHOSTED_NOTE).toBe('Ghosted: no reply in 14 days. Dropped.')
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard', 'quiet-leads'] }),
    )

    // The refetched list no longer carries the dropped lead.
    hooks.useQuietLeads.mockReturnValue(ready(twelveRows.slice(1)))
    rerender(
      <QueryClientProvider client={client}>
        <GoneQuietCard onOpenLead={() => {}} />
      </QueryClientProvider>,
    )

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Business 1' })).toBeNull(),
    )
  })
})
