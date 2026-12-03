// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the labels, the empty state, and the error line.
const hooks = vi.hoisted(() => ({
  useTodayTasks: vi.fn(),
  useReviewInbox: vi.fn(),
  useBobActivity: vi.fn(),
}))

vi.mock('@/hooks/use-today-widgets', () => hooks)

// The interactive cards use the task hooks, the query client and the shared
// TaskDetail sheet. The sheet itself is heavy (it reads a company, contacts,
// activity and the full task list), so it is replaced with a recorder: the
// dashboard widget's job is to open it with the right task and read-only.
const taskHooks = vi.hoisted(() => ({
  useTask: vi.fn(),
  useUpdateTask: vi.fn(),
  useAddTaskEvent: vi.fn(),
  useTaskEvents: vi.fn(),
  useTasks: vi.fn(),
}))
const mutations = vi.hoisted(() => ({
  update: vi.fn(),
  event: vi.fn(),
}))
const queryClientMock = vi.hoisted(() => ({ invalidateQueries: vi.fn() }))
type SheetProps = {
  task: { id: number; title: string } | null
  open: boolean
  onEdit?: unknown
  onApprove?: (taskId: number) => unknown
  onDeny?: (taskId: number, note: string) => unknown
  actionError?: string | null
}
const detailMock = vi.hoisted(() => ({
  calls: [] as SheetProps[],
}))

vi.mock('@/hooks/use-tasks', () => ({
  useTask: taskHooks.useTask,
  useTasks: taskHooks.useTasks,
  useUpdateTask: taskHooks.useUpdateTask,
}))
vi.mock('@/hooks/use-task-events', () => ({
  useAddTaskEvent: taskHooks.useAddTaskEvent,
  useTaskEvents: taskHooks.useTaskEvents,
}))
vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>()
  return { ...actual, useQueryClient: () => queryClientMock }
})
vi.mock('@/components/tasks/TaskDetail', () => ({
  TaskDetail: (props: SheetProps) => {
    detailMock.calls.push(props)
    return null
  },
}))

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
  taskHooks.useTask.mockReset()
  taskHooks.useUpdateTask.mockReset()
  taskHooks.useAddTaskEvent.mockReset()
  taskHooks.useTaskEvents.mockReset()
  taskHooks.useTasks.mockReset()
  mutations.update.mockReset()
  mutations.event.mockReset()
  queryClientMock.invalidateQueries.mockReset()
  detailMock.calls.length = 0

  hooks.useTodayTasks.mockReturnValue(ready([]))
  hooks.useReviewInbox.mockReturnValue(ready([]))
  hooks.useBobActivity.mockReturnValue(ready([]))
  taskHooks.useTask.mockReturnValue({ data: null, isLoading: false, error: null })
  taskHooks.useTaskEvents.mockReturnValue({ data: [], isLoading: false, error: null })
  taskHooks.useTasks.mockReturnValue({ data: [], isLoading: false, error: null })
  mutations.update.mockResolvedValue({})
  mutations.event.mockResolvedValue({})
  taskHooks.useUpdateTask.mockReturnValue({ mutateAsync: mutations.update, isPending: false })
  taskHooks.useAddTaskEvent.mockReturnValue({ mutateAsync: mutations.event, isPending: false })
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

  it('prints 0 for a successful empty read, not the empty state', () => {
    const { container } = render(<TodayTasksWidget />)
    expect(container.textContent).toBe('0')
    expect(screen.queryByText('No data yet')).toBeNull()
  })

  it('prints the row count when a blocked task is due today', () => {
    hooks.useTodayTasks.mockReturnValue(ready([rows[0]]))
    const { container } = render(<TodayTasksWidget />)
    expect(container.textContent).toBe('1')
  })

  it('prints the whole count with no list and no Open button', () => {
    hooks.useTodayTasks.mockReturnValue(ready(rows))
    const { container } = render(<TodayTasksWidget />)

    expect(container.textContent).toBe('3')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Open / })).toBeNull()
    expect(screen.queryByText('Overdue report')).toBeNull()
    expect(screen.queryByText('Blocked today')).toBeNull()
  })

  it('still says Loading... while the read is in flight', () => {
    hooks.useTodayTasks.mockReturnValue({ data: undefined, isLoading: true, error: null })
    render(<TodayTasksWidget />)
    expect(screen.getByText('Loading...')).toBeTruthy()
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

  it('opens the shared read-only TaskDetail sheet for a review row', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    taskHooks.useTask.mockReturnValue(ready({ id: 1009, title: 'Oldest review' }))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Open Oldest review' }))

    await waitFor(() => {
      const last = detailMock.calls.at(-1)
      expect(last?.open).toBe(true)
      expect(last?.task?.id).toBe(1009)
      expect(last?.onEdit).toBeUndefined()
      // The sheet gets the same approve and deny the list buttons call.
      expect(typeof last?.onApprove).toBe('function')
      expect(typeof last?.onDeny).toBe('function')
    })
  })

  it('writes through the sheet approve and deny the list already uses', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    taskHooks.useTask.mockReturnValue(ready({ id: 1009, title: 'Oldest review' }))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Open Oldest review' }))
    await waitFor(() => expect(detailMock.calls.at(-1)?.onApprove).toBeTypeOf('function'))
    const sheet = detailMock.calls.at(-1)!

    await sheet.onApprove?.(1009)
    expect(mutations.update).toHaveBeenCalledWith({ id: 1009, status: 'done' })
    expect(mutations.event).toHaveBeenCalledWith({
      task_id: 1009,
      actor: 'human',
      kind: 'comment',
      body: 'Approved.',
    })

    mutations.update.mockClear()
    mutations.event.mockClear()

    // A blank note inside the sheet is not a deny: nothing writes.
    await sheet.onDeny?.(1009, '   ')
    expect(mutations.update).not.toHaveBeenCalled()
    expect(mutations.event).not.toHaveBeenCalled()

    await sheet.onDeny?.(1009, ' Add the audit date. ')
    expect(mutations.update).toHaveBeenCalledWith({
      id: 1009,
      status: 'todo',
      assigned_to: 'bob',
    })
    expect(mutations.event).toHaveBeenCalledWith({
      task_id: 1009,
      actor: 'human',
      kind: 'comment',
      body: 'Sent back: Add the audit date.',
    })
  })

  it('shows Approve and Deny inside the real sheet and blocks an empty deny', async () => {
    const { TaskDetail: RealTaskDetail } = await vi.importActual<
      typeof import('@/components/tasks/TaskDetail')
    >('@/components/tasks/TaskDetail')
    const onApprove = vi.fn()
    const onDeny = vi.fn()

    render(
      <RealTaskDetail
        task={
          {
            id: 1009,
            title: 'Oldest review',
            status: 'review',
            priority: 'medium',
            assigned_to: 'human',
            due_date: null,
            description: null,
            notes: null,
            wpa_businesses: null,
            wpa_contracts: null,
          } as never
        }
        open
        onOpenChange={vi.fn()}
        onApprove={onApprove}
        onDeny={onDeny}
        actionError="Could not approve that task."
      />,
    )

    expect(screen.getByRole('alert').textContent).toBe('Could not approve that task.')

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(onApprove).toHaveBeenCalledWith(1009)

    fireEvent.click(screen.getByRole('button', { name: 'Deny' }))
    const note = screen.getByRole('textbox', { name: 'Why send back' })
    expect(note).toBeTruthy()

    const sendBack = screen.getByRole('button', { name: 'Send back' }) as HTMLButtonElement
    expect(sendBack.disabled).toBe(true)
    fireEvent.click(sendBack)
    expect(onDeny).not.toHaveBeenCalled()

    fireEvent.change(note, { target: { value: 'Add the audit date.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send back' }))
    expect(onDeny).toHaveBeenCalledWith(1009, 'Add the audit date.')
  })

  it('shows Could not approve that task when the update fails', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    mutations.update.mockRejectedValueOnce(new Error('no write'))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Approve Oldest review' }))

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Could not approve that task.'),
    )
    expect(mutations.event).not.toHaveBeenCalled()
  })

  it('shows Could not approve that task inside the open sheet when its approve fails', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    taskHooks.useTask.mockReturnValue(ready({ id: 1009, title: 'Oldest review' }))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Open Oldest review' }))
    await waitFor(() => expect(typeof detailMock.calls.at(-1)?.onApprove).toBe('function'))

    mutations.update.mockRejectedValueOnce(new Error('no write'))
    await detailMock.calls.at(-1)!.onApprove!(1009)

    await waitFor(() =>
      expect(detailMock.calls.at(-1)?.actionError).toBe('Could not approve that task.'),
    )
    expect(mutations.event).not.toHaveBeenCalled()
  })

  it('approves a task with status done and then an Approved event', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Approve Oldest review' }))

    await waitFor(() => expect(mutations.event).toHaveBeenCalledTimes(1))
    expect(mutations.update).toHaveBeenCalledWith({ id: 1009, status: 'done' })
    expect(mutations.event).toHaveBeenCalledWith({
      task_id: 1009,
      actor: 'human',
      kind: 'comment',
      body: 'Approved.',
    })
    expect(mutations.update.mock.calls[0][0]).not.toHaveProperty('notes')
    expect(mutations.update.mock.invocationCallOrder[0]).toBeLessThan(
      mutations.event.mock.invocationCallOrder[0],
    )
    // The dashboard view is refreshed after the decision.
    expect(queryClientMock.invalidateQueries).toHaveBeenCalled()
  })

  it('blocks deny until a note is written', () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Deny Oldest review' }))

    const sendBack = screen.getByRole('button', { name: 'Send back' }) as HTMLButtonElement
    expect(sendBack.disabled).toBe(true)
    fireEvent.click(sendBack)
    expect(mutations.update).not.toHaveBeenCalled()
    expect(mutations.event).not.toHaveBeenCalled()
  })

  it('sends a task back to bob with a required Sent back note', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Deny Oldest review' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for Oldest review' }), {
      target: { value: 'Add the audit date.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send back' }))

    await waitFor(() => expect(mutations.event).toHaveBeenCalledTimes(1))
    expect(mutations.update).toHaveBeenCalledWith({
      id: 1009,
      status: 'todo',
      assigned_to: 'bob',
    })
    expect(mutations.event).toHaveBeenCalledWith({
      task_id: 1009,
      actor: 'human',
      kind: 'comment',
      body: 'Sent back: Add the audit date.',
    })
    expect(mutations.update.mock.calls[0][0]).not.toHaveProperty('notes')
  })

  it('adds a note without changing the status', async () => {
    hooks.useReviewInbox.mockReturnValue(ready(rows))
    render(<ReviewInboxWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Note Oldest review' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for Oldest review' }), {
      target: { value: 'Looks good to me.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }))

    await waitFor(() => expect(mutations.event).toHaveBeenCalledTimes(1))
    expect(mutations.update).not.toHaveBeenCalled()
    expect(mutations.event).toHaveBeenCalledWith({
      task_id: 1009,
      actor: 'human',
      kind: 'comment',
      body: 'Looks good to me.',
    })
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

    // The bodies are lazy imports, so they appear after the first paint. The
    // tasks card is one number now, so it has no table.
    await waitFor(() =>
      expect(
        document.querySelector('article[data-widget="today_tasks"] [data-card-body]')?.textContent,
      ).toBe('1'),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="review_inbox"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="bob_activity"] table')).toBeTruthy(),
    )

    expect(document.querySelector('article[data-widget="today_tasks"]')?.textContent).not.toContain(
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
