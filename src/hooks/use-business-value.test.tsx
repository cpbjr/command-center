// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by spies. The value hooks read the base
// wpa_businesses table, so the chain is from -> select -> eq -> maybeSingle for
// the read and from -> update -> eq for the write.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useBusinessValue, useUpdateBusinessValue } from './use-businesses'

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, Wrapper }
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
})

describe('useBusinessValue', () => {
  it('selects est_monthly_value from the base table for one company', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { est_monthly_value: 2500 },
      error: null,
    })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinessValue('b1'), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('wpa_businesses')
    expect(select).toHaveBeenCalledWith('est_monthly_value')
    expect(eq).toHaveBeenCalledWith('id', 'b1')
    expect(result.current.data).toBe(2500)
    expect(client.getQueryData(['businesses', 'value', 'b1'])).toBe(2500)
  })

  it('returns null when the company has no value row', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinessValue('b1'), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('surfaces a read error', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: new Error('denied') })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBusinessValue('b1'), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})

describe('useUpdateBusinessValue', () => {
  it('updates est_monthly_value on the base table and invalidates the read', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { client, Wrapper } = makeWrapper()
    client.setQueryData(['businesses', 'value', 'b1'], 2500)
    const { result } = renderHook(() => useUpdateBusinessValue(), { wrapper: Wrapper })

    await result.current.mutateAsync({ id: 'b1', est_monthly_value: 2500 })

    expect(db.from).toHaveBeenCalledWith('wpa_businesses')
    expect(update).toHaveBeenCalledWith({ est_monthly_value: 2500 })
    expect(eq).toHaveBeenCalledWith('id', 'b1')
    expect(client.getQueryState(['businesses', 'value', 'b1'])?.isInvalidated).toBe(true)
  })

  // Kimi round 1 blocking finding: saving a value must refetch the pipeline
  // value card, so the dashboard pipeline-value key has to be invalidated too.
  it('invalidates the dashboard pipeline-value card when a value is saved', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { client, Wrapper } = makeWrapper()
    client.setQueryData(['dashboard', 'pipeline-value'], { total: 1200 })
    const { result } = renderHook(() => useUpdateBusinessValue(), { wrapper: Wrapper })

    await result.current.mutateAsync({ id: 'b1', est_monthly_value: 3000 })

    expect(client.getQueryState(['dashboard', 'pipeline-value'])?.isInvalidated).toBe(true)
  })

  it('saves null when the value is cleared', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useUpdateBusinessValue(), { wrapper: Wrapper })

    await result.current.mutateAsync({ id: 'b1', est_monthly_value: null })

    expect(update).toHaveBeenCalledWith({ est_monthly_value: null })
  })

  it('surfaces a write error', async () => {
    const eq = vi.fn().mockResolvedValue({ error: new Error('denied') })
    const update = vi.fn().mockReturnValue({ eq })
    db.from.mockReturnValue({ update })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useUpdateBusinessValue(), { wrapper: Wrapper })

    await expect(result.current.mutateAsync({ id: 'b1', est_monthly_value: 2500 })).rejects.toThrow(
      'denied',
    )
  })
})
