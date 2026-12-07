// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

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
  useDeleteTask: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

// Keep the real useCreateTask so a card created on this screen runs the same
// business resolution the app runs. Only the list/update/delete hooks are
// replaced, because the sheet reaches for them.
vi.mock('@/hooks/use-tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/use-tasks')>()
  return { ...actual, ...taskHooks }
})

// The contract lookup is the one read this test stubs: a project reaches its
// business through the contract, not through the project row.
const contractLookup = vi.hoisted(() => vi.fn(async () => 'biz-from-contract'))

vi.mock('@/lib/task-company', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/task-company')>()
  return { ...actual, contractBusinessId: contractLookup }
})

const db = vi.hoisted(() => ({ from: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from } }))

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
  db.from.mockReset()
})

afterEach(cleanup)

function renderProject(projectId = 7) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ProjectDetail projectId={projectId} onBack={vi.fn()} onEditProject={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('ProjectDetail header', () => {
  it('shows the project code next to the name', () => {
    renderProject()

    const heading = screen.getByRole('heading', { level: 2, name: /P7/ })
    expect(within(heading).getByText('P7')).toBeTruthy()
    expect(within(heading).getByText('Project with a task')).toBeTruthy()
  })

  it('shows P13 for project 13', () => {
    projectHooks.useProject.mockReturnValue({
      data: { ...project, id: 13, name: 'Improve Command Center' },
      isLoading: false,
    })

    renderProject(13)

    const heading = screen.getByRole('heading', { level: 2, name: /P13/ })
    expect(within(heading).getByText('P13')).toBeTruthy()
    expect(within(heading).getByText('Improve Command Center')).toBeTruthy()
  })
})

describe('ProjectDetail task row', () => {
  it('opens the read sheet when a task row is clicked', () => {
    renderProject()

    fireEvent.click(screen.getByRole('button', { name: /Task inside project/ }))

    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByText('Task inside project')).toBeTruthy()
    expect(screen.queryByText('Edit Task')).toBeNull()
    expect(screen.queryByText('New Task')).toBeNull()
  })

  it('closes the sheet and opens the form when Edit is clicked', () => {
    renderProject()

    fireEvent.click(screen.getByRole('button', { name: /Task inside project/ }))
    const sheet = screen.getByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: /Edit/ }))

    expect(screen.getByText('Edit Task')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Task inside project' })).toBeNull()
  })
})

describe('ProjectDetail new task', () => {
  it("writes the contract's business on a card created here", async () => {
    projectHooks.useProject.mockReturnValue({
      data: { ...project, contract_id: 7 },
      isLoading: false,
    })

    const inserted: Record<string, unknown>[] = []
    db.from.mockImplementation((table: string) => {
      if (table !== 'wpa_tasks') throw new Error(`unexpected table: ${table}`)
      return {
        insert: (row: Record<string, unknown>) => {
          inserted.push(row)
          return {
            select: () => ({
              single: async () => ({ data: { id: 1, ...row }, error: null }),
            }),
          }
        },
      }
    })

    renderProject()

    fireEvent.click(screen.getByRole('button', { name: /Add Task/ }))
    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Project card' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }))

    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(contractLookup).toHaveBeenCalledWith(7)
    expect(inserted[0]).toMatchObject({
      business_id: 'biz-from-contract',
      contract_id: 7,
      project_id: 7,
    })
    expect(inserted[0]).not.toHaveProperty('origin')
  })
})
