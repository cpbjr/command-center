// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TaskDetail } from './TaskDetail'
import type { Task } from '@/hooks/use-tasks'
import { queryKeys } from '@/lib/query-keys'

// A tiny in-memory stand-in for the rows this sheet reads and writes. The
// update the sheet sends is recorded verbatim so the tests can assert exactly
// which columns the write touched.
const db = vi.hoisted(() => ({
  task: null as Record<string, unknown> | null,
  companyTasks: [] as Record<string, unknown>[],
  events: [] as Record<string, unknown>[],
  activity: [] as Record<string, unknown>[],
  contacts: [] as Record<string, unknown>[],
  business: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  failNextUpdate: false,
  gate: null as Promise<void> | null,
}))

vi.mock('@/lib/supabase', () => {
  type Row = Record<string, unknown>

  function result(table: string, mode: string, payload: Row | undefined, eq: Row) {
    if (mode === 'update') {
      if (db.failNextUpdate) {
        db.failNextUpdate = false
        return { data: null, error: new Error('write failed') }
      }
      const next = { ...(db.task ?? {}), ...(payload ?? {}) }
      db.task = next
      db.updates.push(payload ?? {})
      return { data: next, error: null }
    }

    if (mode !== 'select') return { data: null, error: null }

    switch (table) {
      case 'wpa_tasks':
        // A read by id is the one row; the company's task list has no id filter.
        return { data: eq.id == null ? db.companyTasks : db.task, error: null }
      case 'wpa_task_events':
        return { data: db.events, error: null }
      case 'wpa_activity':
        return { data: db.activity, error: null }
      case 'wpa_contacts':
        return { data: db.contacts, error: null }
      case 'wpa_businesses_with_score':
        return { data: db.business, error: null }
      default:
        return { data: [], error: null }
    }
  }

  function builder(table: string) {
    let mode = 'select'
    let payload: Row | undefined
    const eq: Row = {}

    const respond = () => {
      const gate = db.gate
      return gate
        ? gate.then(() => result(table, mode, payload, eq))
        : Promise.resolve(result(table, mode, payload, eq))
    }

    const chain: Record<string, unknown> = {
      select: () => chain,
      order: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      in: () => chain,
      ilike: () => chain,
      update: (next: Row) => {
        mode = 'update'
        payload = next
        return chain
      },
      insert: (next: Row) => {
        mode = 'insert'
        payload = next
        return chain
      },
      delete: () => {
        mode = 'delete'
        return chain
      },
      eq: (column: string, value: unknown) => {
        eq[column] = value
        return chain
      },
      maybeSingle: () => respond(),
      single: () => respond(),
      then: (resolve: unknown, reject: unknown) =>
        respond().then(resolve as never, reject as never),
    }

    return chain
  }

  return {
    supabase: {
      from: (table: string) => builder(table),
      rpc: async () => ({ data: null, error: null }),
    },
  }
})

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'Call the owner',
    description: null,
    notes: null,
    summary: 'Owner wants a quote by Friday.',
    status: 'todo',
    priority: 'medium',
    due_date: null,
    business_id: null,
    contract_id: null,
    project_id: null,
    category: 'Client Work',
    assigned_to: 'human',
    is_template: false,
    tags: [],
    completed_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    last_generated_at: null,
    recurrence_rule: null,
    wpa_contracts: null,
    wpa_businesses: null,
    ...overrides,
  } as unknown as Task
}

function renderOpen(task: Task | null, props: Record<string, unknown> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  const view = render(
    <TaskDetail task={task} open onOpenChange={() => {}} {...props} />,
    { wrapper: Wrapper },
  )
  return { ...view, client, invalidate }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

beforeEach(() => {
  db.task = null
  db.companyTasks = []
  db.events = []
  db.activity = []
  db.contacts = []
  db.business = null
  db.updates = []
  db.failNextUpdate = false
  db.gate = null
})

describe('TaskDetail header actions', () => {
  it('renders at a readable desktop width with Edit in the header when no onEdit is passed', () => {
    renderOpen(makeTask())

    const sheet = document.querySelector('[data-slot="sheet-content"]') as HTMLElement
    expect(sheet.className).toContain('sm:max-w-2xl')
    expect(sheet.className).toContain('xl:max-w-3xl')
    expect(sheet.className).toContain('sm:w-full')
    expect(sheet.className).not.toContain('sm:max-w-lg')

    const header = document.querySelector('[data-slot="sheet-header"]') as HTMLElement
    const edit = screen.getByRole('button', { name: /Edit/ })
    expect(header.contains(edit)).toBe(true)
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeTruthy()
  })

  it('still hands Edit to the page when the parent passes onEdit', () => {
    const onEdit = vi.fn()
    const task = makeTask()
    renderOpen(task, { onEdit })

    fireEvent.click(screen.getByRole('button', { name: /Edit/ }))
    expect(onEdit).toHaveBeenCalledWith(task)
    expect(screen.queryByPlaceholderText('Task title')).toBeNull()
  })

  it('opens the task form prefilled and shows the saved title in the sheet', async () => {
    const task = makeTask()
    db.task = { ...task }
    renderOpen(task)

    fireEvent.click(screen.getByRole('button', { name: /Edit/ }))

    const title = screen.getByPlaceholderText('Task title') as HTMLInputElement
    expect(title.value).toBe('Call the owner')

    fireEvent.change(title, { target: { value: 'Call the owner about the quote' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(db.updates.length).toBe(1)
    })
    expect(db.updates[0].title).toBe('Call the owner about the quote')
    expect(await screen.findByText('Call the owner about the quote')).toBeTruthy()
  })
})

describe('TaskDetail mark complete', () => {
  it('writes only the status and its completed timestamp, then offers Reopen', async () => {
    const task = makeTask()
    db.task = { ...task }
    const { invalidate } = renderOpen(task)

    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }))

    await waitFor(() => {
      expect(db.updates.length).toBe(1)
    })
    expect(Object.keys(db.updates[0]).sort()).toEqual(['completed_at', 'status'])
    expect(db.updates[0].status).toBe('done')
    expect(db.updates[0].completed_at).toEqual(expect.any(String))

    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy()
    expect(screen.getAllByText('Done').length).toBeGreaterThan(0)

    // The list behind the sheet refreshes without a manual reload: the task
    // keys, plus the two dashboard views that are not under the task root.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.tasks.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.todayTasks() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.reviewInbox() })
  })

  it('shows the pending state while the write is in flight', async () => {
    const task = makeTask()
    db.task = { ...task }
    renderOpen(task)

    let release = () => {}
    db.gate = new Promise<void>((resolve) => {
      release = resolve
    })

    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }))

    const pending = await screen.findByRole('button', { name: /Saving/ }) as HTMLButtonElement
    expect(pending.disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull()

    db.gate = null
    release()

    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy()
  })

  it('sends a completed task back to todo from Reopen', async () => {
    const task = makeTask({ status: 'done', completed_at: '2026-12-01T00:00:00Z' })
    db.task = { ...task }
    renderOpen(task)

    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }))

    await waitFor(() => {
      expect(db.updates.length).toBe(1)
    })
    expect(db.updates[0].status).toBe('todo')
    expect(db.updates[0].completed_at).toBeNull()
    expect(await screen.findByRole('button', { name: 'Mark complete' })).toBeTruthy()
  })

  it('shows a plain error line and claims no success when the write fails', async () => {
    const task = makeTask()
    db.task = { ...task }
    db.failNextUpdate = true
    renderOpen(task)

    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Could not mark this task complete.')
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull()
    expect(screen.getAllByText('To Do').length).toBeGreaterThan(0)
  })
})

describe('TaskDetail wrapping layout', () => {
  // A layout test in happy-dom can only assert the classes that make the text
  // wrap. The sheet stays full width on mobile, so the long text has to break
  // inside the panel at 360 instead of pushing the panel wider.
  it('breaks long free text instead of truncating it', async () => {
    const longSummary = 'summary '.repeat(40).trim()
    const longWord = 'supercalifragilisticexpialidocious'.repeat(4)
    const longActivity = `left a message for ${longWord} about the audit`
    const longCompany = `The ${longWord} Company`
    const longUrl = `www.${longWord}.com`
    const longContact = `${longWord} ${longWord}`

    db.business = {
      id: 'b1',
      name: longCompany,
      website_url: `https://${longUrl}`,
      phone: '+15555550123',
      rating: null,
      user_rating_count: null,
    }
    db.contacts = [{ id: 1, business_id: 'b1', name: longContact, role: null }]
    db.activity = [
      {
        id: 10,
        business_id: 'b1',
        type: 'call',
        summary: longActivity,
        occurred_at: '2026-12-04T18:00:00Z',
        created_at: '2026-12-04T18:00:00Z',
      },
    ]

    const task = makeTask({
      summary: longSummary,
      wpa_businesses: {
        id: 'b1',
        name: longCompany,
        lifecycle_stage: 'client',
        gbp_primary_type: 'plumber',
      },
    })
    db.task = { ...task }
    renderOpen(task)

    const summary = screen.getByTestId('task-summary')
    expect(summary.className).toContain('break-words')
    expect(summary.className).not.toMatch(/truncate|line-clamp/)

    const activity = await screen.findByText(longActivity)
    expect(activity.className).toContain('break-words')
    expect(activity.className).not.toContain('truncate')

    const company = screen.getByText(longCompany)
    expect(company.className).toContain('break-words')
    expect(company.className).not.toContain('truncate')

    const url = await screen.findByRole('link', { name: longUrl })
    expect(url.className).toContain('break-words')
    expect(url.className).not.toContain('truncate')

    const phone = screen.getByRole('link', { name: '(555) 555-0123' })
    expect(phone.className).toContain('break-words')

    const contact = await screen.findByText(longContact)
    expect(contact.className).toContain('break-words')
    expect(contact.className).not.toContain('truncate')
  })
})
