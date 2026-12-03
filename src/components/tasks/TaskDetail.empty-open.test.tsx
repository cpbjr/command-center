// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TaskDetail } from './TaskDetail'

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }))

function renderOpen(task: null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return render(<TaskDetail task={task} open onOpenChange={() => {}} />, { wrapper: Wrapper })
}

afterEach(() => {
  cleanup()
})

describe('TaskDetail empty open', () => {
  it('names the sheet before the task has loaded', () => {
    const errors: string[] = []
    const capture = (...args: unknown[]) => {
      errors.push(args.map(String).join(' '))
    }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(capture)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(capture)
    renderOpen(null)
    expect(screen.getByText('Task')).toBeTruthy()
    expect(screen.getByText('Loading the task.')).toBeTruthy()
    expect(errors.join('\n')).not.toContain('requires a `DialogTitle`')
    expect(errors.join('\n')).not.toContain('Missing `Description`')
    errorSpy.mockRestore()
    warnSpy.mockRestore()
  })
})
