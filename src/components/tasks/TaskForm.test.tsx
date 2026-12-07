// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

beforeEach(() => {
  vi.clearAllMocks()
  taskHooks.useCreateTask.mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue({ id: 1 }),
    isPending: false,
  })
  taskHooks.useUpdateTask.mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue({ id: 1 }),
    isPending: false,
  })
  taskHooks.useDeleteTask.mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
  })
})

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

describe('TaskForm company errors', () => {
  const COMPANY_MESSAGE =
    'This card belongs to a company. Pick one, or create a standalone card from the Tasks page.'

  it('shows the company message instead of calling create when a business card has no company', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 1 })
    taskHooks.useCreateTask.mockReturnValue({ mutateAsync, isPending: false })
    const onOpenChange = vi.fn()

    render(<TaskForm open onOpenChange={onOpenChange} task={null} origin="business" />)

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Business card' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(COMPANY_MESSAGE)
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('keeps the dialog and the typed title when a create rejects', async () => {
    const mutateAsync = vi.fn().mockRejectedValue(new Error('network down'))
    taskHooks.useCreateTask.mockReturnValue({ mutateAsync, isPending: false })
    const onOpenChange = vi.fn()

    render(<TaskForm open onOpenChange={onOpenChange} task={null} origin="standalone" />)

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Keep my title' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Could not save: network down')
    expect(mutateAsync).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(
      (screen.getByPlaceholderText('Task title') as HTMLInputElement).value,
    ).toBe('Keep my title')
  })

  it('saves a standalone create with no company and shows no alert', async () => {
    const saved = { id: 7 }
    const mutateAsync = vi.fn().mockResolvedValue(saved)
    taskHooks.useCreateTask.mockReturnValue({ mutateAsync, isPending: false })
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()

    render(
      <TaskForm
        open
        onOpenChange={onOpenChange}
        task={null}
        origin="standalone"
        onSaved={onSaved}
      />,
    )

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Standalone card' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({
      origin: 'standalone',
      title: 'Standalone card',
    })
    expect(screen.queryByRole('alert')).toBeNull()
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onSaved).toHaveBeenCalledWith(saved)
  })

  it('does not render the clear-company control on a business-origin create', () => {
    render(
      <TaskForm
        open
        onOpenChange={vi.fn()}
        task={null}
        origin="business"
        defaultBusinessId="biz-pine"
        defaultBusinessName="Pine Valley"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Pine Valley' }))

    expect(screen.queryByRole('button', { name: 'None' })).toBeNull()
  })

  it('still renders the clear-company control on a standalone create', () => {
    render(<TaskForm open onOpenChange={vi.fn()} task={null} origin="standalone" />)

    fireEvent.click(screen.getByRole('button', { name: 'None' }))

    // The trigger and the picker's "None" row are both labelled None now.
    expect(screen.getAllByRole('button', { name: 'None' })).toHaveLength(2)
  })
})
