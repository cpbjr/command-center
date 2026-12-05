// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TaskDetail } from './TaskDetail'
import type { Task } from '@/hooks/use-tasks'

// The task-events read is the only query this sheet makes for a task with no
// company. Stub the chain so it resolves to an empty event list.
vi.mock('@/lib/supabase', () => {
  const result = { data: [], error: null }
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => Promise.resolve(result),
  }
  return { supabase: { from: () => chain } }
})

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'Call the owner',
    description: null,
    notes: null,
    summary: null,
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

function renderOpen(task: Task | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return render(<TaskDetail task={task} open onOpenChange={() => {}} />, { wrapper: Wrapper })
}

afterEach(() => {
  cleanup()
})

describe('TaskDetail empty open', () => {
  it('names the sheet before the task has loaded', () => {
    const errors: string[] = []
    const capture = (...args: unknown[]) => {
      errors.push(args.map(String).join(' '))
    }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(capture)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(capture)
    renderOpen(null)
    expect(screen.getByText('Task')).toBeTruthy()
    expect(screen.getByText('Loading the task.')).toBeTruthy()
    expect(errors.join('\n')).not.toContain('requires a `DialogTitle`')
    expect(errors.join('\n')).not.toContain('Missing `Description`')
    errorSpy.mockRestore()
    warnSpy.mockRestore()
  })
})

describe('TaskDetail summary and history toggle', () => {
  it('shows No summary yet when the task has no summary', () => {
    renderOpen(makeTask())

    expect(screen.getByTestId('task-summary').textContent).toBe('No summary yet')
  })

  it('reads the summary column, not the description', () => {
    renderOpen(makeTask({ summary: 'Owner wants a quote by Friday.', description: 'Internal note.' }))

    expect(screen.getByTestId('task-summary').textContent).toBe('Owner wants a quote by Friday.')
    expect(screen.queryByText('Internal note.')).toBeNull()
  })

  it('does not truncate a 400 character summary', () => {
    const long = 'word '.repeat(80).trim()
    renderOpen(makeTask({ summary: long }))

    const node = screen.getByTestId('task-summary')
    expect(node.textContent).toBe(long)
    expect(node.className).not.toMatch(/line-clamp|truncate/)
    expect(node.className).toContain('whitespace-pre-wrap')
  })

  it('starts closed and toggles notes and history with aria-expanded', () => {
    renderOpen(makeTask({ description: 'Do the thing' }))

    const closed = screen.getByRole('button', { name: 'Notes and history' })
    expect(closed.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Description')).toBeNull()
    expect(screen.queryByTestId('task-history')).toBeNull()

    fireEvent.click(closed)
    const opened = screen.getByRole('button', { name: 'Hide notes and history' })
    expect(opened.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Description')).toBeTruthy()
    expect(screen.getByTestId('task-history')).toBeTruthy()

    fireEvent.click(opened)
    expect(screen.getByRole('button', { name: 'Notes and history' }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Description')).toBeNull()
  })

  it('renders with every optional field missing and an empty state inside the toggle', () => {
    renderOpen(makeTask())

    expect(screen.getByTestId('task-summary').textContent).toBe('No summary yet')
    fireEvent.click(screen.getByRole('button', { name: 'Notes and history' }))

    expect(screen.getByTestId('task-history').textContent).toContain(
      'No notes, description or events yet',
    )
  })
})
