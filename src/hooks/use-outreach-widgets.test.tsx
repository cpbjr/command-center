// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by two spies, so these tests read what the
// hooks ask for: the table, the columns, the RPC name and its date arguments.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useAppointments, useDashboardTargets, useWeeklyOutreach } from './use-outreach-widgets'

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

describe('useWeeklyOutreach', () => {
  it('calls the RPC with the eight-week Denver window', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const now = new Date('2026-12-03T12:00:00Z')
    const { result } = renderHook(() => useWeeklyOutreach(now), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.rpc).toHaveBeenCalledWith('f_weekly_outreach', {
      from_date: '2026-10-12',
      to_date: '2026-12-03',
    })
  })

  it('returns the rows and shares one cache key for the window', async () => {
    const rows = [{ week_start: '2026-11-30', first_touches: 3, total_touches: 5 }]
    db.rpc.mockResolvedValue({ data: rows, error: null })

    const { client, Wrapper } = makeWrapper()
    const now = new Date('2026-12-03T12:00:00Z')
    const { result } = renderHook(() => useWeeklyOutreach(now), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(rows)
    expect(client.getQueryData(['dashboard', 'weekly-outreach', '2026-10-12', '2026-12-03'])).toEqual(
      rows,
    )
  })

  it('surfaces a read error instead of an empty table', async () => {
    db.rpc.mockResolvedValue({ data: null, error: new Error('no function') })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useWeeklyOutreach(new Date('2026-12-03T12:00:00Z')), {
      wrapper: Wrapper,
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no function'))
  })
})

describe('useAppointments', () => {
  it('calls the appointments RPC with the same window', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const now = new Date('2026-12-03T12:00:00Z')
    const { result } = renderHook(() => useAppointments(now), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.rpc).toHaveBeenCalledWith('f_appointments', {
      from_date: '2026-10-12',
      to_date: '2026-12-03',
    })
  })
})

describe('useDashboardTargets', () => {
  it('selects the two target columns from the targets table', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { key: 'weekly_first_touches', value: 20 },
        { key: 'weekly_appointments', value: 3 },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useDashboardTargets(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('dashboard_targets')
    expect(select).toHaveBeenCalledWith('key, value')
    expect(result.current.data).toHaveLength(2)
  })

  it('surfaces a read error', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('denied') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useDashboardTargets(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
