// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const projectHooks = vi.hoisted(() => ({
  useProjects: vi.fn(),
  useProject: vi.fn(() => ({ data: null, isLoading: false })),
  useProjectTasks: vi.fn(() => ({ data: [] })),
  useProjectUpdates: vi.fn(() => ({ data: [] })),
  useCreateProjectUpdate: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useDeleteProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useCreateProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useUpdateProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-projects', () => projectHooks)

const contractHooks = vi.hoisted(() => ({
  useContracts: vi.fn(() => ({ data: [] })),
}))

vi.mock('@/hooks/use-contracts', () => contractHooks)

import { ProjectList } from './ProjectList'
import type { Project } from '@/hooks/use-projects'

function project(overrides: Partial<Project> & Pick<Project, 'id' | 'name'>): Project {
  return {
    status: 'active',
    priority: 'medium',
    category: 'Client Work',
    owner: 'Christopher',
    description: null,
    due_date: null,
    start_date: null,
    progress_pct: 0,
    budget_cents: 0,
    budget_spent_cents: 0,
    next_milestone: null,
    agent_status: 'idle',
    agent_notes: null,
    last_agent_activity: null,
    contract_id: null,
    tags: [],
    wpa_contracts: null,
    ...overrides,
  } as unknown as Project
}

const allProjects = [
  project({ id: 1, name: 'Due now project', due_date: '2026-12-04' }),
  project({ id: 2, name: 'Future project', due_date: '2027-01-20' }),
  project({ id: 3, name: 'No date project', due_date: null }),
  project({ id: 4, name: 'Completed project', status: 'completed', due_date: '2026-12-04' }),
]

beforeEach(() => {
  projectHooks.useProjects.mockReset()
  projectHooks.useProjects.mockImplementation((filters?: { status?: string }) => ({
    data: allProjects.filter((p) => !filters?.status || p.status === filters.status),
    isLoading: false,
  }))
})

afterEach(cleanup)

describe('ProjectList opening view', () => {
  it('starts on Active projects and shows only the due or overdue ones', () => {
    render(<ProjectList />)

    expect(projectHooks.useProjects.mock.calls[0][0]).toMatchObject({ status: 'active' })
    expect(screen.getByText('Due now project')).toBeTruthy()
    expect(screen.queryByText('Future project')).toBeNull()
    expect(screen.queryByText('Completed project')).toBeNull()
    expect(screen.queryByText('No date project')).toBeNull()
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect((screen.getByLabelText('Due date filter') as HTMLSelectElement).value).toBe('due')
  })

  it('brings back future and undated projects under All due dates', () => {
    render(<ProjectList />)

    fireEvent.change(screen.getByLabelText('Due date filter'), { target: { value: 'all' } })

    expect(screen.getByText('Due now project')).toBeTruthy()
    expect(screen.getByText('Future project')).toBeTruthy()
    expect(screen.getByText('No date project')).toBeTruthy()
    expect(screen.queryByText('Completed project')).toBeNull()
  })

  it('offers both due filter choices', () => {
    render(<ProjectList />)

    const select = screen.getByLabelText('Due date filter') as HTMLSelectElement
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      'Due & overdue',
      'All due dates',
    ])
  })
})
