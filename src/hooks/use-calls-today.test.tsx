// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is a spy, so the test reads what the count query asks
// for: the table, the exact head count, the type filter and the Denver day.
const db = vi.hoisted(() => ({ from: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from } }))

import { useCallsToday } from './use-calls-today'

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, Wrapper }
}

function makeBuilder(result: { count: number | null; error: Error | null }) {
  const lt = vi.fn().mockResolvedValue(result)
  const gte = vi.fn().mockReturnValue({ lt })
  const eq = vi.fn().mockReturnValue({ gte })
  const select = vi.fn().mockReturnValue({ eq })
  db.from.mockReturnValue({ select })
  return { from: db.from, select, eq, gte, lt }
}

beforeEach(() => {
  db.from.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('useCallsToday', () => {
  it('asks for an exact head count of call activity on the Denver day', async () => {
    const { from, select, eq, gte, lt } = makeBuilder({ count: 2, error: null })
    const { Wrapper } = makeWrapper()
    const now = new Date('2026-12-07T12:00:00-07:00')

    const { result } = renderHook(() => useCallsToday(now), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.data).toBe(2))
    expect(from).toHaveBeenCalledWith('wpa_activity')
    expect(select).toHaveBeenCalledWith('id', { count: 'exact', head: true })
    expect(eq).toHaveBeenCalledWith('type', 'call')
    expect(gte).toHaveBeenCalledWith('occurred_at', '2026-12-07T07:00:00.000Z')
    expect(lt).toHaveBeenCalledWith('occurred_at', '2026-12-08T07:00:00.000Z')
  })

  it('counts a late Mountain evening as today, not tomorrow', async () => {
    const { gte, lt } = makeBuilder({ count: 1, error: null })
    const { Wrapper } = makeWrapper()
    const evening = new Date('2026-12-05T18:00:00-07:00')

    const { result } = renderHook(() => useCallsToday(evening), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.data).toBe(1))
    expect(gte).toHaveBeenCalledWith('occurred_at', '2026-12-05T07:00:00.000Z')
    expect(lt).toHaveBeenCalledWith('occurred_at', '2026-12-06T07:00:00.000Z')
  })

  it('reports 0 when the count cannot be read and throws the error', async () => {
    makeBuilder({ count: null, error: new Error('nope') })
    const { Wrapper } = makeWrapper()

    const { result } = renderHook(() => useCallsToday(new Date('2026-12-07T12:00:00-07:00')), {
      wrapper: Wrapper,
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })
})
