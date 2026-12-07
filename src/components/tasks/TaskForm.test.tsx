// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const taskHooks = vi.hoisted(() => ({
  useCreateTask: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useUpdateTask: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useDeleteTask: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-tasks', () => taskHooks)

const taskEventHooks = vi.hoisted(() => ({
  useTaskEvents: vi.fn(() => ({ data: [] })),
  useAddTaskEvent: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-task-events', () => taskEventHooks)

const businessHooks = vi.hoisted(() => ({
  useBusinessesSimple: vi.fn(() => ({ data: [], isLoading: false })),
}))

vi.mock('@/hooks/use-businesses', () => businessHooks)

import { TaskForm } from './TaskForm'
import type { Task } from '@/hooks/use-tasks'

afterEach(cleanup)

describe('TaskForm dialog', () => {
  it('names what the empty form does', () => {
    render(<TaskForm open onOpenChange={vi.fn()} task={null} />)

    expect(
      screen.getByText('Set the task title, category, status, company and due date.'),
    ).toBeTruthy()
  })

  it('shows defined select values when an existing task has no status or category', () => {
    const legacy = {
      id: 1,
      title: 'Legacy task',
      status: undefined,
      category: undefined,
      priority: 'medium',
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
    } as unknown as Task

    render(<TaskForm open onOpenChange={vi.fn()} task={legacy} />)

    expect(screen.getAllByText('To Do').length).toBeGreaterThan(0)
    expect(screen.getAllByText('WPA Own').length).toBeGreaterThan(0)
  })

  it('carries the business id when opened from a business', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 1 })
    taskHooks.useCreateTask.mockReturnValue({ mutateAsync, isPending: false })

    render(
      <TaskForm
        open
        onOpenChange={vi.fn()}
        task={null}
        defaultBusinessId="biz-pine"
        defaultBusinessName="Pine Valley"
        origin="business"
      />,
    )

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Business card' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({
      business_id: 'biz-pine',
      origin: 'business',
    })
  })
})
