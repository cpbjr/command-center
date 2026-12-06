// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ProjectCard } from './ProjectCard'
import type { Project } from '@/hooks/use-projects'

afterEach(cleanup)

function makeProject(overrides: Record<string, unknown> = {}): Project {
  return {
    id: 13,
    name: 'Improve Command Center',
    status: 'active',
    priority: 'medium',
    category: 'WPA Own',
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

describe('ProjectCard project code', () => {
  it('renders the P13 code next to the project name', () => {
    render(<ProjectCard project={makeProject()} onClick={vi.fn()} />)

    expect(screen.getByText('P13')).toBeTruthy()
    expect(screen.getByText('Improve Command Center')).toBeTruthy()

    const line = screen.getByText('P13').parentElement
    expect(line?.textContent).toBe('P13·Improve Command Center')
  })

  it('renders no stray P when the id is missing', () => {
    render(<ProjectCard project={makeProject({ id: undefined, name: 'Alpha Report' })} onClick={vi.fn()} />)

    expect(screen.getByText('Alpha Report')).toBeTruthy()
    expect(screen.queryByText(/^P\d*$/)).toBeNull()
    expect(document.body.textContent).not.toContain('Pundefined')
    expect(document.body.textContent).not.toContain('PNaN')
  })
})
