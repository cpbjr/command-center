// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const projectHooks = vi.hoisted(() => ({
  useProject: vi.fn(),
  useProjectTasks: vi.fn(),
  useProjectUpdates: vi.fn(() => ({ data: [] })),
  useCreateProjectUpdate: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useDeleteProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-projects', () => projectHooks)

const taskHooks = vi.hoisted(() => ({
  useTasks: vi.fn(() => ({ data: [] })),
  useUpdateTask: vi.fn(() => ({ mutate: vi.fn() })),
  useCreateTask: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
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
  useBusiness: vi.fn(() => ({ data: null, error: null })),
}))

vi.mock('@/hooks/use-businesses', () => businessHooks)

const contactHooks = vi.hoisted(() => ({
  useBusinessContacts: vi.fn(() => ({ data: [] })),
}))

vi.mock('@/hooks/use-contacts', () => contactHooks)

const activityHooks = vi.hoisted(() => ({
  useActivity: vi.fn(() => ({ data: [] })),
}))

vi.mock('@/hooks/use-activity', () => activityHooks)

import { ProjectDetail } from './ProjectDetail'
import type { Project } from '@/hooks/use-projects'
import type { Task } from '@/hooks/use-tasks'

const project = {
  id: 7,
  name: 'Project with a task',
  status: 'active',
  priority: 'medium',
  category: 'Client Work',
  owner: 'Christopher',
  description: null,
  due_date: '2026-12-20',
  start_date: '2026-12-01',
  progress_pct: 10,
  budget_cents: 0,
  budget_spent_cents: 0,
  next_milestone: null,
  agent_status: 'idle',
  agent_notes: null,
  last_agent_activity: null,
  contract_id: null,
  tags: [],
  wpa_contracts: null,
} as unknown as Project

const linkedTask = {
  id: 42,
  title: 'Task inside project',
  status: 'todo',
  priority: 'high',
  category: 'Client Work',
  assigned_to: 'human',
  description: null,
  notes: null,
  due_date: '2026-12-04',
  business_id: null,
  contract_id: null,
  project_id: 7,
  is_template: false,
  tags: [],
  wpa_contracts: null,
  wpa_businesses: null,
} as unknown as Task

beforeEach(() => {
  projectHooks.useProject.mockReturnValue({ data: project, isLoading: false })
  projectHooks.useProjectTasks.mockReturnValue({ data: [linkedTask] })
})

afterEach(cleanup)

describe('ProjectDetail header', () => {
  it('shows the project code next to the name', () => {
    render(<ProjectDetail projectId={7} onBack={vi.fn()} onEditProject={vi.fn()} />)

    const heading = screen.getByRole('heading', { level: 2, name: /P7/ })
    expect(within(heading).getByText('P7')).toBeTruthy()
    expect(within(heading).getByText('Project with a task')).toBeTruthy()
  })

  it('shows P13 for project 13', () => {
    projectHooks.useProject.mockReturnValue({
      data: { ...project, id: 13, name: 'Improve Command Center' },
      isLoading: false,
    })

    render(<ProjectDetail projectId={13} onBack={vi.fn()} onEditProject={vi.fn()} />)

    const heading = screen.getByRole('heading', { level: 2, name: /P13/ })
    expect(within(heading).getByText('P13')).toBeTruthy()
    expect(within(heading).getByText('Improve Command Center')).toBeTruthy()
  })
})

describe('ProjectDetail task row', () => {
  it('opens the read sheet when a task row is clicked', () => {
    render(<ProjectDetail projectId={7} onBack={vi.fn()} onEditProject={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: /Task inside project/ }))

    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByText('Task inside project')).toBeTruthy()
    expect(screen.queryByText('Edit Task')).toBeNull()
    expect(screen.queryByText('New Task')).toBeNull()
  })

  it('closes the sheet and opens the form when Edit is clicked', () => {
    render(<ProjectDetail projectId={7} onBack={vi.fn()} onEditProject={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: /Task inside project/ }))
    const sheet = screen.getByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: /Edit/ }))

    expect(screen.getByText('Edit Task')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Task inside project' })).toBeNull()
  })
})
