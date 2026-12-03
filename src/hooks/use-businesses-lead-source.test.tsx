// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by spies. The list read walks
// from -> select -> order -> range and then the lead_source filter; the write
// walks from -> update -> eq.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useBusinesses, useUpdateBusinessLeadSource } from './use-businesses'

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, Wrapper }
}

const baseOptions = {
  page: 0,
  pageSize: 50,
  stageFilter: [],
  scoreRange: [0, 5] as [number, number],
  search: '',
  category: '',
  noWebsite: false,
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
})

describe('useBusinesses lead source filter', () => {
  it('filters the list view on lead_source when a source is picked', async () => {
    const eq = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
    const range = vi.fn().mockReturnValue({ eq })
    const order = vi.fn().mockReturnValue({ range })
    const select = vi.fn().mockReturnValue({ order })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(
      () => useBusinesses({ ...baseOptions, leadSource: 'maps_scan' }),
      { wrapper: Wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(db.from).toHaveBeenCalledWith('wpa_businesses_with_score')
    expect(eq).toHaveBeenCalledWith('lead_source', 'maps_scan')
  })

  it('does not filter on lead_source when All sources is picked', async () => {
    const eq = vi.fn()
    const range = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
    const order = vi.fn().mockReturnValue({ range })
    const select = vi.fn().mockReturnValue({ order })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(
      () => useBusinesses({ ...baseOptions, leadSource: '' }),
      { wrapper: Wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(eq).not.toHaveBeenCalled()
  })
})

describe('useUpdateBusinessLeadSource', () => {
  it('writes lead_source on the base table and invalidates the business reads', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { client, Wrapper } = makeWrapper()
    client.setQueryData(['businesses', baseOptions], { data: [], count: 0 })
    const { result } = renderHook(() => useUpdateBusinessLeadSource(), { wrapper: Wrapper })

    await result.current.mutateAsync({ id: 'b1', lead_source: 'referral' })

    expect(db.from).toHaveBeenCalledWith('wpa_businesses')
    expect(update).toHaveBeenCalledWith({ lead_source: 'referral' })
    expect(eq).toHaveBeenCalledWith('id', 'b1')
    expect(client.getQueryState(['businesses', baseOptions])?.isInvalidated).toBe(true)
  })

  it('saves null when the source is cleared', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useUpdateBusinessLeadSource(), { wrapper: Wrapper })

    await result.current.mutateAsync({ id: 'b1', lead_source: null })

    expect(update).toHaveBeenCalledWith({ lead_source: null })
  })

  it('surfaces a write error', async () => {
    const eq = vi.fn().mockResolvedValue({ error: new Error('denied') })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useUpdateBusinessLeadSource(), { wrapper: Wrapper })

    await expect(
      result.current.mutateAsync({ id: 'b1', lead_source: 'event' }),
    ).rejects.toThrow('denied')
  })
})
