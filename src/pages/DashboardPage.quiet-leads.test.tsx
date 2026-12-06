// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// One page, one registry entry: the quiet leads widget reaches the Sales
// column through the registry, so the setter has to travel that path too.
const hooks = vi.hoisted(() => ({
  useWidgetCatalog: vi.fn(),
  useBusiness: vi.fn(),
  useCallList: vi.fn(),
  useTodayTasks: vi.fn(),
  useGate: vi.fn(),
  useCallsToday: vi.fn(),
  useQuietLeads: vi.fn(),
  useMoveToStage: vi.fn(),
  useAddActivity: vi.fn(),
}))

// What the page handed the one lead sheet it mounts. The quiet lead name must
// land here, not in a second sheet of its own.
const sheet = vi.hoisted(() => ({ open: false, businessId: null as string | null }))

vi.mock('@/hooks/use-dashboard', () => ({ useWidgetCatalog: hooks.useWidgetCatalog }))
vi.mock('@/hooks/use-businesses', () => ({
  useBusiness: hooks.useBusiness,
  useMoveToStage: hooks.useMoveToStage,
}))
vi.mock('@/hooks/use-call-list', () => ({ useCallList: hooks.useCallList }))
vi.mock('@/hooks/use-today-widgets', () => ({ useTodayTasks: hooks.useTodayTasks }))
vi.mock('@/hooks/use-gate', () => ({ useGate: hooks.useGate }))
vi.mock('@/hooks/use-calls-today', () => ({ useCallsToday: hooks.useCallsToday }))
vi.mock('@/hooks/use-crm-widgets', () => ({ useQuietLeads: hooks.useQuietLeads }))
vi.mock('@/hooks/use-activity', () => ({ useAddActivity: hooks.useAddActivity }))
vi.mock('@/hooks/use-tasks', () => ({
  useTask: () => ({ data: null, isLoading: false, error: null }),
}))

// The real registry only carries the quiet leads body, so the Sales column
// renders it instead of a lazy import that would reach Supabase.
vi.mock('@/lib/widgets', async () => {
  const { default: QuietLeadsWidget } = await import('@/components/dashboard/QuietLeadsWidget')
  return { WIDGET_COMPONENTS: { quiet_leads: QuietLeadsWidget } }
})
vi.mock('@/components/dashboard/ReviewInboxWidget', () => ({ default: () => null }))
vi.mock('@/components/dashboard/CallsPace', () => ({ default: () => null }))
vi.mock('@/components/dashboard/OpenDeals', () => ({ default: () => null }))
vi.mock('@/components/leads/LeadDetail', () => ({
  LeadDetail: ({ business, open }: { business: { id: string } | null; open: boolean }) => {
    sheet.open = open
    sheet.businessId = business?.id ?? null
    return null
  },
}))
vi.mock('@/components/tasks/TaskDetail', () => ({ TaskDetail: () => null }))

import DashboardPage from './DashboardPage'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

function renderSales() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/?tab=sales']}>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  sheet.open = false
  sheet.businessId = null
  hooks.useWidgetCatalog.mockReturnValue(ready([]))
  hooks.useBusiness.mockImplementation((id: string | null) => ({
    data: id ? { id, name: 'Quiet Forty' } : null,
    isLoading: false,
    error: null,
  }))
  hooks.useCallList.mockReturnValue(ready([]))
  hooks.useTodayTasks.mockReturnValue(ready([]))
  hooks.useGate.mockReturnValue({ payingClients: 0, isLoading: false, error: null })
  hooks.useCallsToday.mockReturnValue({ data: 0, isLoading: false, error: null })
  hooks.useQuietLeads.mockReturnValue(
    ready([
      {
        business_id: 'q1',
        business_name: 'Quiet Forty',
        stage: 'lead',
        last_touch: '2026-10-24T15:00:00Z',
        days_quiet: 40,
      },
    ]),
  )
  hooks.useMoveToStage.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
  hooks.useAddActivity.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
})

afterEach(cleanup)

describe('Sales tab quiet leads', () => {
  it('opens the one lead sheet from a quiet lead name', async () => {
    renderSales()

    // The body arrives through the registry, so it may paint after the shell.
    const name = await screen.findByRole('button', { name: 'Quiet Forty' })
    fireEvent.click(name)

    expect(sheet.open).toBe(true)
    expect(sheet.businessId).toBe('q1')
  })

  it('keeps the quiet lead row header over the name button', async () => {
    renderSales()
    await screen.findByRole('rowheader', { name: 'Quiet Forty' })

    expect(screen.queryAllByRole('button', { name: 'Quiet Forty' })).toHaveLength(1)
    expect(sheet.open).toBe(false)
  })
})
