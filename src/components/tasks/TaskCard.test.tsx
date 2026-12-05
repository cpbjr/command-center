// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const taskHooks = vi.hoisted(() => ({
  useUpdateTask: vi.fn(() => ({ mutate: vi.fn() })),
}))

vi.mock('@/hooks/use-tasks', () => taskHooks)

const businessHooks = vi.hoisted(() => ({
  useBusiness: vi.fn(() => ({ data: null })),
}))

vi.mock('@/hooks/use-businesses', () => businessHooks)

import { TaskCard } from './TaskCard'
import type { Task, TaskStatus } from '@/hooks/use-tasks'

function task(status: TaskStatus | undefined): Task {
  return {
    id: 1,
    title: 'Status fallback task',
    status,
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
  } as unknown as Task
}

afterEach(cleanup)

describe('TaskCard status select', () => {
  it('renders a defined value on the first render when status is missing', () => {
    const messages: string[] = []
    const capture = (...args: unknown[]) => messages.push(args.map(String).join(' '))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(capture)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(capture)

    const { rerender } = render(<TaskCard task={task(undefined)} />)
    const select = document.querySelector('select') as HTMLSelectElement
    expect(select.value).toBe('todo')

    rerender(<TaskCard task={task('in_progress')} />)
    expect((document.querySelector('select') as HTMLSelectElement).value).toBe('in_progress')
    expect(messages.join('\n')).not.toMatch(/uncontrolled/i)

    errorSpy.mockRestore()
    warnSpy.mockRestore()
  })

  it('uses the task status when one is present', () => {
    render(<TaskCard task={task('blocked')} />)

    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('blocked')
  })
})
