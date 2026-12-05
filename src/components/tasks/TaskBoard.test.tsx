// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

const taskHooks = vi.hoisted(() => ({
  useUpdateTask: vi.fn(() => ({ mutate: vi.fn() })),
}))

vi.mock('@/hooks/use-tasks', () => taskHooks)

const businessHooks = vi.hoisted(() => ({
  useBusiness: vi.fn(() => ({ data: null })),
}))

vi.mock('@/hooks/use-businesses', () => businessHooks)

import { TaskBoard } from './TaskBoard'
import type { Task } from '@/hooks/use-tasks'

function task(overrides: Partial<Task> & Pick<Task, 'id' | 'title'>): Task {
  return {
    status: 'todo',
    priority: 'medium',
    category: 'Client Work',
    assigned_to: 'human',
    description: null,
    notes: null,
    due_date: null,
    business_id: null,
    contract_id: null,
    project_id: null,
    is_template: false,
    tags: [],
    wpa_contracts: null,
    wpa_businesses: null,
    ...overrides,
  } as unknown as Task
}

const tasks = [
  task({ id: 1, title: 'Due yesterday', due_date: '2026-12-04' }),
  task({ id: 2, title: 'Due next week', due_date: '2026-12-12' }),
  task({ id: 3, title: 'Done yesterday', status: 'done', due_date: '2026-12-04' }),
  task({ id: 4, title: 'No due date' }),
]

afterEach(cleanup)

describe('TaskBoard opening view', () => {
  it('shows due and overdue active work and hides the Done column', () => {
    render(<TaskBoard tasks={tasks} onAdd={vi.fn()} onEdit={vi.fn()} />)

    expect(screen.getAllByText('Due yesterday').length).toBeGreaterThan(0)
    expect(screen.queryByText('Due next week')).toBeNull()
    expect(screen.queryByText('Done yesterday')).toBeNull()
    expect(screen.queryByText('No due date')).toBeNull()

    expect(screen.getAllByText('To Do', { selector: 'span' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('In Progress', { selector: 'span' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Blocked', { selector: 'span' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Review', { selector: 'span' }).length).toBeGreaterThan(0)
    expect(screen.queryByText('Done', { selector: 'span' })).toBeNull()
  })

  it('makes the due filter visible in the toolbar', () => {
    render(<TaskBoard tasks={tasks} onAdd={vi.fn()} onEdit={vi.fn()} />)

    const select = screen.getByLabelText('Due date filter') as HTMLSelectElement
    expect(select.value).toBe('due')
    within(select).getByText('Due & overdue')
  })
})
