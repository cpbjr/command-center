// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const projectHooks = vi.hoisted(() => ({
  useProjects: vi.fn(),
  useProject: vi.fn<(id: number | null) => { data: Project | null; isLoading: boolean }>(() => ({
    data: null,
    isLoading: false,
  })),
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

// ProjectDetail pulls its own data hooks; stub them so the back-out test can
// render the real detail without a Supabase client.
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

import { ProjectList } from './ProjectList'
import type { Project } from '@/hooks/use-projects'

// Local calendar dates, the same clock the page compares against.
function dateOnly(offsetDays: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const TODAY = dateOnly(0)
const YESTERDAY = dateOnly(-1)
const TOMORROW = dateOnly(1)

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

function activeProject(id: number, name: string, startDate: string | null): Project {
  return project({ id, name, start_date: startDate })
}

// The live wpa_projects shape: six active projects, five already started and
// one with no start date, plus one completed and one on-hold project.
const liveShape = [
  activeProject(1, 'Improve TurfSheet', dateOnly(-4)),
  activeProject(2, 'Improve CC', dateOnly(-4)),
  activeProject(3, 'Idaho GCSA trade show booth', dateOnly(-2)),
  activeProject(4, 'Small Business Learning Seminar', dateOnly(-8)),
  activeProject(5, 'Standardize weekly client reporting', dateOnly(-60)),
  activeProject(6, 'GBP Review Automation', null),
  project({ id: 7, name: 'Completed website refresh', status: 'completed', start_date: dateOnly(-30) }),
  project({ id: 8, name: 'On hold rebrand', status: 'on_hold', start_date: dateOnly(-20) }),
]

let projects: Project[]

beforeEach(() => {
  projects = [...liveShape]
  projectHooks.useProjects.mockReset()
  projectHooks.useProjects.mockImplementation((filters?: { status?: string }) => ({
    data: projects.filter((p) => !filters?.status || p.status === filters.status),
    isLoading: false,
  }))
  projectHooks.useProject.mockImplementation((id: number | null) => ({
    data: projects.find((p) => p.id === id) ?? null,
    isLoading: false,
  }))
})

afterEach(cleanup)

function statusTrigger(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Status filter' })
}

async function chooseStatus(name: string) {
  fireEvent.pointerDown(statusTrigger(), {
    button: 0,
    ctrlKey: false,
    pointerType: 'mouse',
  })
  fireEvent.click(await screen.findByRole('option', { name }))
}

function cardCount(container: HTMLElement): number {
  return container.querySelectorAll('[data-slot="card"]').length
}

describe('ProjectList opening view', () => {
  it('opens on In progress and asks for the active projects', () => {
    render(<ProjectList />)

    expect(projectHooks.useProjects.mock.calls[0][0]).toMatchObject({ status: 'active' })
    expect(statusTrigger().textContent).toBe('In progress')
  })

  it('shows the five active projects that have already started', () => {
    const { container } = render(<ProjectList />)

    expect(cardCount(container)).toBe(5)
    expect(screen.getByText('Improve TurfSheet')).toBeTruthy()
    expect(screen.getByText('Standardize weekly client reporting')).toBeTruthy()
    expect(screen.queryByText('GBP Review Automation')).toBeNull()
    expect(screen.queryByText('Completed website refresh')).toBeNull()
  })

  it('leaves out an active project with no start date', () => {
    projects = [
      activeProject(1, 'Started project', YESTERDAY),
      activeProject(2, 'Undated project', null),
    ]

    const { container } = render(<ProjectList />)

    expect(screen.getByText('Started project')).toBeTruthy()
    expect(screen.queryByText('Undated project')).toBeNull()
    expect(cardCount(container)).toBe(1)
  })

  it('leaves out an active project that starts in the future', () => {
    projects = [
      activeProject(1, 'Starting long ago', dateOnly(-30)),
      activeProject(2, 'Starting last month', dateOnly(-21)),
      activeProject(3, 'Starting last week', dateOnly(-7)),
      activeProject(4, 'Starting two days ago', dateOnly(-2)),
      activeProject(5, 'Starting yesterday', YESTERDAY),
      activeProject(6, 'Starting tomorrow', TOMORROW),
    ]

    const { container } = render(<ProjectList />)

    expect(cardCount(container)).toBe(5)
    expect(screen.getByText('Starting yesterday')).toBeTruthy()
    expect(screen.queryByText('Starting tomorrow')).toBeNull()
  })

  it('counts a project that starts today and not one that starts tomorrow', () => {
    projects = [
      activeProject(1, 'Starts today', TODAY),
      activeProject(2, 'Starts tomorrow', TOMORROW),
    ]

    const { container } = render(<ProjectList />)

    expect(screen.getByText('Starts today')).toBeTruthy()
    expect(screen.queryByText('Starts tomorrow')).toBeNull()
    expect(cardCount(container)).toBe(1)
  })

  it('stays on In progress after opening a project and backing out', () => {
    const { container } = render(<ProjectList />)

    fireEvent.click(screen.getByText('Improve TurfSheet'))
    fireEvent.click(screen.getByRole('button', { name: 'Projects' }))

    expect(statusTrigger().textContent).toBe('In progress')
    expect(cardCount(container)).toBe(5)
  })
})

describe('ProjectList status choices', () => {
  it('shows every project under All statuses', async () => {
    const { container } = render(<ProjectList />)

    await chooseStatus('All statuses')

    expect(cardCount(container)).toBe(8)
    expect(screen.getByText('GBP Review Automation')).toBeTruthy()
    expect(screen.getByText('Completed website refresh')).toBeTruthy()
    expect(screen.getByText('On hold rebrand')).toBeTruthy()
  })

  it('shows all six active projects under Active', async () => {
    const { container } = render(<ProjectList />)

    await chooseStatus('Active')

    expect(cardCount(container)).toBe(6)
    expect(screen.getByText('GBP Review Automation')).toBeTruthy()
    expect(screen.queryByText('Completed website refresh')).toBeNull()
    expect(screen.queryByText('On hold rebrand')).toBeNull()
  })

  it('keeps the count line in step with the rows on screen', async () => {
    render(<ProjectList />)

    expect(screen.getByText('5 active / 5 total')).toBeTruthy()

    await chooseStatus('All statuses')

    expect(screen.getByText('6 active / 8 total')).toBeTruthy()
  })
})

describe('ProjectList due filter', () => {
  it('offers both due filter choices', () => {
    render(<ProjectList />)

    const select = screen.getByLabelText('Due date filter') as HTMLSelectElement
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      'Due & overdue',
      'All due dates',
    ])
  })

  it('narrows In progress to the projects that are due or overdue', () => {
    projects = [
      project({ id: 1, name: 'Due started', start_date: YESTERDAY, due_date: YESTERDAY }),
      project({ id: 2, name: 'No due started', start_date: YESTERDAY, due_date: null }),
    ]

    const { container } = render(<ProjectList />)

    fireEvent.change(screen.getByLabelText('Due date filter'), { target: { value: 'due' } })

    expect(cardCount(container)).toBe(1)
    expect(screen.getByText('Due started')).toBeTruthy()
    expect(screen.queryByText('No due started')).toBeNull()
  })
})
