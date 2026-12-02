// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the labels, the empty state, and the error line.
const hooks = vi.hoisted(() => ({
  useTodayTasks: vi.fn(),
  useReviewInbox: vi.fn(),
  useBobActivity: vi.fn(),
}))

vi.mock('@/hooks/use-today-widgets', () => hooks)

import TodayTasksWidget from './TodayTasksWidget'
import ReviewInboxWidget from './ReviewInboxWidget'
import BobActivityWidget from './BobActivityWidget'
import WidgetBoard from './WidgetBoard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

beforeEach(() => {
  hooks.useTodayTasks.mockReset()
  hooks.useReviewInbox.mockReset()
  hooks.useBobActivity.mockReset()
  hooks.useTodayTasks.mockReturnValue(ready([]))
  hooks.useReviewInbox.mockReturnValue(ready([]))
  hooks.useBobActivity.mockReturnValue(ready([]))
})

afterEach(cleanup)

describe('TodayTasksWidget', () => {
  const rows = [
    {
      task_id: 1003,
      title: 'Blocked today',
      status: 'blocked',
      due_date: '2026-12-02',
      days_overdue: 0,
      company_name: 'Acme Co',
    },
    {
      task_id: 1001,
      title: 'Overdue report',
      status: 'todo',
      due_date: '2026-11-29',
      days_overdue: 3,
      company_name: 'Acme Co',
    },
    {
      task_id: 1011,
      title: 'No company today',
      status: 'in_progress',
      due_date: '2026-12-02',
      days_overdue: 0,
      company_name: null,
    },
  ]

  it('prints the oldest due date first with a due label and the company', () => {
    hooks.useTodayTasks.mockReturnValue(ready(rows))
    render(<TodayTasksWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Overdue report',
      'Blocked today',
      'No company today',
    ])
    expect(screen.getByText('Overdue by 3 days')).toBeTruthy()
    expect(screen.getAllByText('Due today')).toHaveLength(2)
    expect(screen.getAllByText('Acme Co')).toHaveLength(2)
    expect(screen.getByText('No company')).toBeTruthy()
    // A task due today is not overdue, and its status is the app's label.
    expect(screen.getByText('In Progress')).toBeTruthy()
  })

  it('says No data yet when nothing is due', () => {
    render(<TodayTasksWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useTodayTasks.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<TodayTasksWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('ReviewInboxWidget', () => {
  const rows = [
    {
      task_id: 1008,
      title: 'Review too',
      company_name: 'Beta LLC',
      entered_review_at: '2026-12-01T18:00:00+00:00',
    },
    {
      task_id: 1009,
      title: 'Oldest review',
      company_name: 'Acme Co',
      entered_review_at: '2026-11-22T18:00:00+00:00',
    },
  ]

  it('prints the oldest review first with the company and the review date', () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    render(<ReviewInboxWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Oldest review',
      'Review too',
    ])
    expect(screen.getByText('Acme Co')).toBeTruthy()
    expect(screen.getByText('Beta LLC')).toBeTruthy()
    expect(screen.getByText('Nov 22, 2026')).toBeTruthy()
    expect(screen.getByText('Dec 1, 2026')).toBeTruthy()
  })

  it('says No company when the task has no company', () => {
    hooks.useReviewInbox.mockReturnValue(
      ready([
        {
          task_id: 1,
          title: 'Unlinked review',
          company_name: null,
          entered_review_at: '2026-12-01T18:00:00+00:00',
        },
      ]),
    )
    render(<ReviewInboxWidget />)
    expect(screen.getByText('No company')).toBeTruthy()
  })

  it('says No data yet when nothing is in review', () => {
    render(<ReviewInboxWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useReviewInbox.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<ReviewInboxWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('BobActivityWidget', () => {
  const rows = [
    {
      activity_id: 2,
      type: 'call',
      summary: 'Called Acme about the audit',
      business_id: 'dash-t1',
      happened_at: '2026-12-01T18:00:00+00:00',
    },
    {
      activity_id: 4,
      type: 'stage_change',
      summary: 'Moved Acme to client',
      business_id: null,
      happened_at: '2026-12-02T18:00:00+00:00',
    },
  ]

  it('prints the newest activity first with its type label and Denver date', () => {
    hooks.useBobActivity.mockReturnValue(ready(rows))
    render(<BobActivityWidget />)

    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Moved Acme to client',
      'Called Acme about the audit',
    ])
    expect(screen.getByText('Stage change')).toBeTruthy()
    expect(screen.getByText('Call')).toBeTruthy()
    expect(screen.getByText('Dec 2, 2026')).toBeTruthy()
    expect(screen.getByText('Dec 1, 2026')).toBeTruthy()
  })

  it('keeps only the ten newest rows', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      activity_id: index + 1,
      type: 'note',
      summary: `Bob note ${index + 1}`,
      business_id: null,
      happened_at: new Date(Date.UTC(2026, 11, 1, index)).toISOString(),
    }))
    hooks.useBobActivity.mockReturnValue(ready(many))
    render(<BobActivityWidget />)

    const headers = screen.getAllByRole('rowheader')
    expect(headers).toHaveLength(10)
    expect(headers[0].textContent).toBe('Bob note 12')
  })

  it('says No data yet when Bob has logged nothing', () => {
    render(<BobActivityWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useBobActivity.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no view'),
    })
    render(<BobActivityWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('registry wiring', () => {
  it('renders the three today bodies inside their board cards', async () => {
    hooks.useTodayTasks.mockReturnValue(
      ready([
        {
          task_id: 1001,
          title: 'Overdue report',
          status: 'todo',
          due_date: '2026-11-29',
          days_overdue: 3,
          company_name: 'Acme Co',
        },
      ]),
    )
    hooks.useReviewInbox.mockReturnValue(
      ready([
        {
          task_id: 1009,
          title: 'Oldest review',
          company_name: 'Acme Co',
          entered_review_at: '2026-11-22T18:00:00+00:00',
        },
      ]),
    )
    hooks.useBobActivity.mockReturnValue(
      ready([
        {
          activity_id: 4,
          type: 'stage_change',
          summary: 'Moved Acme to client',
          business_id: null,
          happened_at: '2026-12-02T18:00:00+00:00',
        },
      ]),
    )

    render(
      <WidgetBoard
        board={[
          { key: 'today_tasks', title: "Today's tasks", state: 'shown', position: 0 },
          { key: 'review_inbox', title: 'Review inbox', state: 'shown', position: 1 },
          { key: 'bob_activity', title: 'Bob activity', state: 'shown', position: 2 },
        ]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The bodies are lazy imports, so they appear after the first paint.
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="today_tasks"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="review_inbox"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="bob_activity"] table')).toBeTruthy(),
    )

    expect(document.querySelector('article[data-widget="today_tasks"]')?.textContent).toContain(
      'Overdue by 3 days',
    )
    expect(document.querySelector('article[data-widget="review_inbox"]')?.textContent).toContain(
      'Oldest review',
    )
    expect(document.querySelector('article[data-widget="bob_activity"]')?.textContent).toContain(
      'Stage change',
    )
  })
})
