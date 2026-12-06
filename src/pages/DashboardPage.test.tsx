// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The page reads every card from a hook, so each hook is a spy: these tests
// are about the shell (header, headings, grid, missing Stops), not the data.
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

// The registry bodies and the heavy sheets are not what this test checks, and
// loading them would reach Supabase. An empty registry keeps the widget cards.
vi.mock('@/lib/widgets', () => ({ WIDGET_COMPONENTS: {} }))
vi.mock('@/components/dashboard/ReviewInboxWidget', () => ({ default: () => null }))
vi.mock('@/components/dashboard/CallsPace', () => ({ default: () => null }))
vi.mock('@/components/dashboard/OpenDeals', () => ({ default: () => null }))
vi.mock('@/components/leads/LeadDetail', () => ({ LeadDetail: () => null }))
vi.mock('@/components/tasks/TaskDetail', () => ({ TaskDetail: () => null }))

import DashboardPage from './DashboardPage'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

function renderPage(path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-05T12:00:00-07:00'))
  hooks.useWidgetCatalog.mockReturnValue(ready([]))
  hooks.useBusiness.mockReturnValue({ data: null, isLoading: false, error: null })
  hooks.useCallList.mockReturnValue(ready([]))
  hooks.useTodayTasks.mockReturnValue(ready([]))
  hooks.useGate.mockReturnValue({ payingClients: 0, isLoading: false, error: null })
  hooks.useCallsToday.mockReturnValue({ data: 0, isLoading: false, error: null })
  hooks.useQuietLeads.mockReturnValue({ data: [], isLoading: false, error: null })
  hooks.useMoveToStage.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
  hooks.useAddActivity.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('DashboardPage header', () => {
  it('prints the Denver date in full under the Dashboard heading on every tab', () => {
    for (const tab of ['today', 'sales', 'finances']) {
      renderPage(`/?tab=${tab}`)
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeTruthy()
      expect(screen.getByTestId('dashboard-date').textContent).toBe('Saturday, December 5, 2026')
      cleanup()
    }
  })
})

describe('DashboardPage Today tab', () => {
  it('names the two cards Calls to Make and Tasks', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Calls to Make' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy()
  })

  it('no longer prints the page date inside the Tasks card', () => {
    renderPage()

    const tasksCard = document.querySelector('section[aria-labelledby="due-or-overdue"]')
    expect(tasksCard).toBeTruthy()
    expect(tasksCard?.textContent).not.toContain('December 5, 2026')
    expect(tasksCard?.textContent).not.toContain('Saturday')
  })

  it('lays the two cards side by side from md and the review inbox full width', () => {
    renderPage()

    expect(document.querySelector('[class*="md:grid-cols-2"]')).toBeTruthy()
    const inbox = screen.getByRole('heading', { name: 'Review inbox' }).closest('section')
    expect(inbox?.className).toContain('md:col-span-2')
  })
})

describe('DashboardPage Sales tab', () => {
  it('has no Stops card or stop_rules section', () => {
    renderPage('/?tab=sales')

    expect(document.querySelector('[data-widget="stop_rules"]')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Stops' })).toBeNull()
  })
})

describe('DashboardPage top cards', () => {
  it('shows the three top cards on Today and Sales and nothing extra on Finances', () => {
    for (const tab of ['today', 'sales']) {
      renderPage(`/?tab=${tab}`)

      expect(screen.getByTestId('gate-days')).toBeTruthy()
      expect(screen.getByTestId('gate-clients')).toBeTruthy()
      expect(screen.getByText('Calls made today')).toBeTruthy()

      cleanup()
    }

    renderPage('/?tab=finances')

    expect(screen.queryByTestId('gate-days')).toBeNull()
    expect(screen.queryByTestId('gate-clients')).toBeNull()
    expect(screen.queryByText('Calls made today')).toBeNull()
  })

  it('keeps the phone order days, clients, calls', () => {
    renderPage()

    const order = Array.from(document.querySelectorAll('[data-card]')).map((card) =>
      card.getAttribute('data-card'),
    )

    expect(order).toEqual(['days-left', 'clients-closed', 'calls-today'])
  })
})

describe('DashboardPage Gone quiet', () => {
  it('prints Gone quiet once on Today and not on Sales', () => {
    renderPage()
    expect(screen.getAllByRole('heading', { name: 'Gone quiet' })).toHaveLength(1)
    cleanup()

    renderPage('/?tab=sales')
    expect(screen.queryByRole('heading', { name: 'Gone quiet' })).toBeNull()
  })

  it('sits under Calls to Make in the left column', () => {
    renderPage()

    const calls = screen.getByRole('heading', { name: 'Calls to Make' }).closest('section')
    const gone = screen.getByRole('heading', { name: 'Gone quiet' }).closest('section')

    expect(calls).toBeTruthy()
    expect(gone).toBeTruthy()

    // Each card sits in its own bordered wrapper; both wrappers share the one
    // left column, and the call list comes first inside it.
    const leftColumn = calls!.parentElement?.parentElement
    expect(leftColumn).toBe(gone!.parentElement?.parentElement)
    expect(
      within(leftColumn as HTMLElement)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Calls to Make', 'Gone quiet'])
  })

  it('keeps the phone order Calls to Make, Gone quiet, Tasks, Review inbox', () => {
    renderPage()

    const names = screen.getAllByRole('heading').map((heading) => heading.textContent?.trim())
    const order = ['Calls to Make', 'Gone quiet', 'Tasks', 'Review inbox'].map((name) =>
      names.indexOf(name),
    )

    expect(order.every((index) => index >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
})
