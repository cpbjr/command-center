// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by one spy, and the books check by another,
// so these tests read what the hooks ask for: the view, the columns, and
// whether the read fires at all.
const db = vi.hoisted(() => ({ from: vi.fn() }))
const canRead = vi.hoisted(() => vi.fn())

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from } }))
vi.mock('@/hooks/use-dashboard', () => ({ useCanReadBooks: canRead }))

import { useExpenses, useMrr, usePnl } from './use-money-widgets'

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
  canRead.mockReset()
  canRead.mockReturnValue({ data: true, isLoading: false })
})

describe('books gate', () => {
  it('does not read the pnl view while the books check is false', async () => {
    canRead.mockReturnValue({ data: false, isLoading: false })
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => usePnl(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))
    expect(db.from).not.toHaveBeenCalled()
  })

  it('does not read the expenses view while the books check is false', async () => {
    canRead.mockReturnValue({ data: false, isLoading: false })
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useExpenses(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))
    expect(db.from).not.toHaveBeenCalled()
  })

  // wpa.v_mrr reads wpa.wpa_contracts only, so the catalog marks the card as
  // not requiring books. A non-books member still sees the card, so the hook
  // must fetch for any authenticated user instead of sitting idle.
  it('reads the mrr view even while the books check is false', async () => {
    canRead.mockReturnValue({ data: false, isLoading: false })
    const select = vi.fn().mockResolvedValue({ data: [{ mrr: 750 }], error: null })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useMrr(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_mrr')
    expect(result.current.data?.mrr).toBe(750)
  })
})

describe('usePnl', () => {
  it('selects the view and returns the newest month first', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { month: '2026-01-01', revenue: 400, expenses: 150, net: 250, owed_to_owner: 150 },
        { month: '2026-03-01', revenue: 0, expenses: 75, net: -75, owed_to_owner: 75 },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => usePnl(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_pnl')
    expect(select).toHaveBeenCalledWith('month, revenue, expenses, net, owed_to_owner')
    expect(result.current.data?.map((row) => row.month)).toEqual([
      '2026-03-01',
      '2026-01-01',
    ])
    expect(client.getQueryData(['dashboard', 'pnl'])).toEqual(result.current.data)
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => usePnl(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})

describe('useExpenses', () => {
  it('selects the view and returns newest month then category', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { month: '2026-01-01', category: 'Software', amount: 100 },
        { month: '2026-01-01', category: 'Office', amount: 50 },
        { month: '2026-03-01', category: 'Office', amount: 75 },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useExpenses(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_expenses')
    expect(select).toHaveBeenCalledWith('month, category, amount')
    expect(result.current.data?.map((row) => `${row.month} ${row.category}`)).toEqual([
      '2026-03-01 Office',
      '2026-01-01 Office',
      '2026-01-01 Software',
    ])
    expect(client.getQueryData(['dashboard', 'expenses'])).toEqual(result.current.data)
  })
})

describe('useMrr', () => {
  it('returns the single row and keeps a real zero', async () => {
    const select = vi.fn().mockResolvedValue({ data: [{ mrr: 0 }], error: null })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useMrr(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_mrr')
    expect(select).toHaveBeenCalledWith('mrr')
    expect(result.current.data?.mrr).toBe(0)
    expect(client.getQueryData(['dashboard', 'mrr'])).toEqual({ mrr: 0 })
  })

  it('returns null when the view has no row', async () => {
    const select = vi.fn().mockResolvedValue({ data: [], error: null })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useMrr(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })
})
