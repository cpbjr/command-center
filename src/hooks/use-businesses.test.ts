// @vitest-environment happy-dom
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by spies. The list read walks
// from -> select -> order -> range and then the filters; the summary merge
// walks from('wpa_businesses') -> select -> in.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useBusinesses } from './use-businesses'

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children)
  }
  return { client, Wrapper }
}

const baseOptions = {
  page: 0,
  pageSize: 50,
  stageFilter: [] as [],
  scoreRange: [0, 5] as [number, number],
  search: '',
  category: '',
  noWebsite: false,
  leadSource: '' as const,
}

const ROWS = [{ id: 'b1', name: 'Acme' }]
const SUMMARY_ROWS: unknown[] = []

// Awaiting a Supabase builder yields its response. The head request has no
// range step, so its builder resolves straight from `order`.
function resolvedThenable(value: unknown) {
  return {
    then: (resolve: (v: unknown) => void) => resolve(value),
  }
}

interface TableMocks {
  select: ReturnType<typeof vi.fn>
  pageRange: ReturnType<typeof vi.fn>
  pageOrder: ReturnType<typeof vi.fn>
  headOrder: ReturnType<typeof vi.fn>
}

// Build the two-branch mock the hook now uses: a page request goes
// select -> order -> range, a count-only request goes select(head) -> order
// and then resolves.
function wireTables(): TableMocks {
  const pageRange = vi.fn()
  const pageOrder = vi.fn().mockReturnValue({ range: pageRange })
  const headOrder = vi.fn()
  const select = vi.fn().mockImplementation((_cols: string, opts?: { head?: boolean }) => {
    if (opts?.head) return { order: headOrder }
    return { order: pageOrder }
  })

  db.from.mockImplementation((table: string) => {
    if (table === 'wpa_businesses') {
      const inFn = vi.fn().mockResolvedValue({ data: SUMMARY_ROWS, error: null })
      return { select: vi.fn().mockReturnValue({ in: inFn }) }
    }
    return { select }
  })

  return { select, pageRange, pageOrder, headOrder }
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
})

describe('useBusinesses paging past the end', () => {
  it('clamps a page past the end to the last real page before sending it', async () => {
    const { pageRange } = wireTables()
    pageRange.mockResolvedValue({ data: ROWS, error: null, count: 100 })

    const options = { ...baseOptions, page: 3 }
    const { client, Wrapper } = makeWrapper()
    // The count the hook already knows for this key: 100 rows, so page 3
    // (offset 150) is off the end and the last real page is offset 50.
    client.setQueryData(['businesses', options], { data: [], count: 100 })

    const { result } = renderHook(() => useBusinesses(options), { wrapper: Wrapper })

    // The seeded cache already reports success; wait for the clamped refetch
    // to replace its rows.
    await waitFor(() => expect(result.current.data?.data).toHaveLength(1))

    expect(pageRange).toHaveBeenCalledTimes(1)
    expect(pageRange).toHaveBeenCalledWith(50, 99)
    expect(result.current.data?.count).toBe(100)
    expect(result.current.data?.data).toHaveLength(1)
    expect(result.current.error).toBeNull()
  })

  it('recovers from PGRST103 with one head count and one refetch of the last page', async () => {
    const { pageRange, headOrder } = wireTables()
    pageRange
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST103', message: 'Requested range not satisfiable' },
        count: null,
      })
      .mockResolvedValueOnce({ data: ROWS, error: null, count: 100 })
    headOrder.mockReturnValue(resolvedThenable({ data: null, error: null, count: 100 }))

    const options = { ...baseOptions, page: 3 }
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinesses(options), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(headOrder).toHaveBeenCalledTimes(1)
    expect(pageRange).toHaveBeenCalledTimes(2)
    expect(pageRange).toHaveBeenNthCalledWith(1, 150, 199)
    expect(pageRange).toHaveBeenNthCalledWith(2, 50, 99)
    expect(result.current.data?.count).toBe(100)
    expect(result.current.data?.data).toHaveLength(1)
    expect(result.current.error).toBeNull()
  })

  it('returns an empty page, not an error, when the true total is zero', async () => {
    const { pageRange, headOrder } = wireTables()
    pageRange.mockResolvedValue({
      data: null,
      error: { code: 'PGRST103', message: 'Requested range not satisfiable' },
      count: null,
    })
    headOrder.mockReturnValue(resolvedThenable({ data: null, error: null, count: 0 }))

    const options = { ...baseOptions, page: 3 }
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinesses(options), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(headOrder).toHaveBeenCalledTimes(1)
    expect(pageRange).toHaveBeenCalledTimes(1)
    expect(result.current.data).toEqual({ data: [], count: 0 })
    expect(result.current.error).toBeNull()
  })

  it('sends the same offset as today for a normal page', async () => {
    const { pageRange } = wireTables()
    pageRange.mockResolvedValue({ data: ROWS, error: null, count: 250 })

    const options = { ...baseOptions, page: 2 }
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinesses(options), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(pageRange).toHaveBeenCalledTimes(1)
    expect(pageRange).toHaveBeenCalledWith(100, 149)
    expect(result.current.data?.count).toBe(250)
  })
})
