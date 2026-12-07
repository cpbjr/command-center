// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

const taskHooks = vi.hoisted(() => ({
  useTasks: vi.fn(() => ({ data: [], isLoading: false })),
}))

vi.mock('@/hooks/use-tasks', () => ({ useTasks: taskHooks.useTasks }))

const seen = vi.hoisted(() => ({ origin: undefined as string | undefined }))

vi.mock('./TaskDetail', () => ({ TaskDetail: () => null }))
vi.mock('./TaskCard', () => ({ TaskCard: () => null }))
vi.mock('./TaskForm', () => ({
  TaskForm: (props: { origin?: string }) => {
    seen.origin = props.origin
    return null
  },
}))

import { EntityTaskList } from './EntityTaskList'

afterEach(() => {
  cleanup()
  seen.origin = undefined
})

describe('EntityTaskList task origin', () => {
  it('does not make a business-origin card when the client has no business', () => {
    render(<EntityTaskList businessId={null} contractId={7} />)

    expect(seen.origin).toBe('standalone')
  })

  it('makes a business-origin card when a business id reached it', () => {
    render(<EntityTaskList businessId="biz-pine" businessName="Pine Valley" />)

    expect(seen.origin).toBe('business')
  })
})
