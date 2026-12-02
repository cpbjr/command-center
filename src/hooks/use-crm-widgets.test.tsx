// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by two spies, so these tests read what the
// hooks ask for: the table, the columns, the RPC name and its arguments.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useQuietLeads, useStageBoard, useStageMovement } from './use-crm-widgets'
import type { MovementPeriod } from '@/lib/crm-widgets'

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

describe('useStageBoard', () => {
  it('selects the view and returns the rows in pipeline order', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { stage: 'client', company_count: 1 },
        { stage: 'lead', company_count: 4 },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useStageBoard(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_stage_board')
    expect(select).toHaveBeenCalledWith('stage, company_count')
    expect(result.current.data).toEqual([
      { stage: 'lead', company_count: 4 },
      { stage: 'client', company_count: 1 },
    ])
    expect(client.getQueryData(['dashboard', 'stage-board'])).toEqual(result.current.data)
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useStageBoard(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})

describe('useStageMovement', () => {
  it('calls the RPC with the Denver week window', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const now = new Date('2026-12-03T12:00:00Z')
    const { result } = renderHook(() => useStageMovement('week', now), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.rpc).toHaveBeenCalledWith('f_stage_movement', {
      from_ts: '2026-11-30T07:00:00.000Z',
      to_ts: '2026-12-03T12:00:00.000Z',
    })
  })

  it('asks again with the month window when the period changes', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const now = new Date('2026-12-03T12:00:00Z')
    const { result, rerender } = renderHook(
      ({ period }: { period: MovementPeriod }) => useStageMovement(period, now),
      { wrapper: Wrapper, initialProps: { period: 'week' as MovementPeriod } },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    rerender({ period: 'month' })

    await waitFor(() =>
      expect(db.rpc).toHaveBeenCalledWith('f_stage_movement', {
        from_ts: '2026-12-01T07:00:00.000Z',
        to_ts: '2026-12-03T12:00:00.000Z',
      }),
    )
  })
})

describe('useQuietLeads', () => {
  it('defaults to 14 days and passes a chosen count through', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const { result, rerender } = renderHook(
      ({ days }: { days?: number }) => useQuietLeads(days),
      { wrapper: Wrapper, initialProps: {} as { days?: number } },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.rpc).toHaveBeenCalledWith('f_quiet_leads', { days: 14 })

    rerender({ days: 30 })
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('f_quiet_leads', { days: 30 }))
  })
})
