// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// The page reads every card from a hook, so each hook is a spy: these tests
// are about the shell (header, headings, grid, missing Stops), not the data.
const hooks = vi.hoisted(() => ({
  useWidgetCatalog: vi.fn(),
  useBusiness: vi.fn(),
  useCallList: vi.fn(),
  useTodayTasks: vi.fn(),
  useGate: vi.fn(),
}))

vi.mock('@/hooks/use-dashboard', () => ({ useWidgetCatalog: hooks.useWidgetCatalog }))
vi.mock('@/hooks/use-businesses', () => ({ useBusiness: hooks.useBusiness }))
vi.mock('@/hooks/use-call-list', () => ({ useCallList: hooks.useCallList }))
vi.mock('@/hooks/use-today-widgets', () => ({ useTodayTasks: hooks.useTodayTasks }))
vi.mock('@/hooks/use-gate', () => ({ useGate: hooks.useGate }))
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
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DashboardPage />
    </MemoryRouter>,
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
