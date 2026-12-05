// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const projectHooks = vi.hoisted(() => ({
  useCreateProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useUpdateProject: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-projects', () => projectHooks)

const contractHooks = vi.hoisted(() => ({
  useContracts: vi.fn(() => ({ data: [] })),
}))

vi.mock('@/hooks/use-contracts', () => contractHooks)

import { ProjectForm } from './ProjectForm'

afterEach(cleanup)

describe('ProjectForm dialog', () => {
  it('names what the empty form does', () => {
    render(<ProjectForm open onOpenChange={vi.fn()} project={null} />)

    expect(
      screen.getByText('Create a project or update its status, dates and budget.'),
    ).toBeTruthy()
  })
})
