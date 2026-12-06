// @vitest-environment happy-dom
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

// The due list reads a view hook, and the task sheet is stubbed: the tests are
// about which tab a widget belongs to and what the due list prints.
const useTodayTasksMock = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-today-widgets', () => ({ useTodayTasks: useTodayTasksMock }))
vi.mock('@/hooks/use-tasks', () => ({ useTask: () => ({ data: null }) }))
vi.mock('@/components/tasks/TaskDetail', () => ({ TaskDetail: () => null }))

import {
  FINANCES_WIDGETS,
  SALES_WIDGETS,
  TABS,
  TODAY_WIDGETS,
  parseTab,
  tabForWidget,
} from './dashboard-tabs'
import { WIDGET_COMPONENTS } from './widgets'
import type { WidgetKey } from './widgets'
import DashboardTabs from '@/components/dashboard/DashboardTabs'
import DueOrOverdue from '@/components/dashboard/DueOrOverdue'

afterEach(() => {
  cleanup()
})

describe('TABS', () => {
  it('lists Today, Sales and Finances in that order', () => {
    expect(TABS).toEqual(['today', 'sales', 'finances'])
  })
})

describe('parseTab', () => {
  it('lands on today for missing and unknown values', () => {
    expect(parseTab(null)).toBe('today')
    expect(parseTab(undefined)).toBe('today')
    expect(parseTab('')).toBe('today')
    expect(parseTab('nope')).toBe('today')
  })

  it('keeps each valid tab', () => {
    expect(parseTab('today')).toBe('today')
    expect(parseTab('sales')).toBe('sales')
    expect(parseTab('finances')).toBe('finances')
  })
})

describe('tabForWidget', () => {
  it('returns a tab for every widget the registry can render', () => {
    for (const key of Object.keys(WIDGET_COMPONENTS) as WidgetKey[]) {
      expect(TABS).toContain(tabForWidget(key))
    }
  })

  it('puts the two today widgets on the today tab', () => {
    expect(tabForWidget('today_tasks')).toBe('today')
    expect(tabForWidget('review_inbox')).toBe('today')
  })

  it('puts the sales widgets on the sales tab', () => {
    for (const key of SALES_WIDGETS) {
      expect(tabForWidget(key)).toBe('sales')
    }
  })

  it('puts every finance widget on the finances tab, even the hidden ones', () => {
    for (const key of [
      'expenses',
      'mrr',
      'pnl',
      'cash_runway',
      'hourly_rate',
      'revenue_by_client',
      'overdue_invoices',
    ] as WidgetKey[]) {
      expect(tabForWidget(key)).toBe('finances')
    }
  })
})

describe('column order', () => {
  it('keeps the sales column in the recipe order, with no Bob overnight card', () => {
    expect(SALES_WIDGETS).toEqual([
      'weekly_outreach',
      'appointments',
      'sales_cycle',
      'stage_movement',
      'stage_board',
      'pipeline_value',
      'lead_sources',
      'quiet_leads',
    ])
  })

  it('keeps Bob activity off every tab column', () => {
    for (const column of [TODAY_WIDGETS, SALES_WIDGETS, FINANCES_WIDGETS]) {
      expect(column).not.toContain('bob_activity')
    }
  })

  it('keeps the finances column to four cards and leaves the rest off', () => {
    expect(FINANCES_WIDGETS).toEqual(['expenses', 'mrr', 'pnl', 'cash_runway'])
    expect(FINANCES_WIDGETS).not.toContain('hourly_rate')
    expect(FINANCES_WIDGETS).not.toContain('revenue_by_client')
    expect(FINANCES_WIDGETS).not.toContain('overdue_invoices')
  })
})

describe('DashboardTabs', () => {
  it('marks the active tab and reports a click', () => {
    const onChange = vi.fn()
    render(createElement(DashboardTabs, { active: 'sales', onChange }))

    const nav = screen.getByRole('navigation', { name: 'Dashboard sections' })
    expect(within(nav).getByRole('button', { name: 'Today' })).toBeTruthy()
    expect(within(nav).getByRole('button', { name: 'Sales' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(
      within(nav).getByRole('button', { name: 'Finances' }).getAttribute('aria-current'),
    ).toBeNull()

    fireEvent.click(within(nav).getByRole('button', { name: 'Finances' }))
    expect(onChange).toHaveBeenCalledWith('finances')
  })
})

describe('DueOrOverdue', () => {
  beforeEach(() => {
    useTodayTasksMock.mockReset()
  })

  it('prints None due for an empty due list', () => {
    useTodayTasksMock.mockReturnValue({ data: [], isLoading: false, error: null })

    render(createElement(DueOrOverdue))

    expect(screen.getByText('Tasks')).toBeTruthy()
    expect(screen.getByText('None due')).toBeTruthy()
  })

  it('renders one line per task, earliest first, with the date in date-only form', () => {
    useTodayTasksMock.mockReturnValue({
      data: [
        {
          task_id: 2,
          title: 'Later task',
          status: 'todo',
          due_date: '2026-12-05',
          days_overdue: 0,
          company_name: null,
        },
        {
          task_id: 1,
          title: 'Overdue task',
          status: 'blocked',
          due_date: '2026-11-29',
          days_overdue: 6,
          company_name: 'Acme Co',
        },
      ],
      isLoading: false,
      error: null,
    })

    render(createElement(DueOrOverdue))

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Overdue task')).toBeTruthy()
    expect(within(items[0]).getByText('Nov 29, 2026')).toBeTruthy()
    expect(within(items[1]).getByText('Later task')).toBeTruthy()
    expect(within(items[1]).getByText('Dec 5, 2026')).toBeTruthy()
  })
})
