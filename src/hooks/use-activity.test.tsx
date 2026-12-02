// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The client is replaced by spies, so these tests read what the appointment
// path asks for: the append_activity RPC and then the scheduled_for update on
// the row it returned.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useAddActivity } from './use-activity'

const activity = {
  id: 7,
  business_id: 'biz-1',
  type: 'appointment' as const,
  summary: 'Booked the walkthrough',
  occurred_at: '2026-12-02T00:00:00Z',
  created_at: '2026-12-02T00:00:00Z',
}

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, Wrapper }
}

function mockUpdate(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn().mockResolvedValue(result)
  const select = vi.fn().mockReturnValue({ maybeSingle })
  const eq = vi.fn().mockReturnValue({ select })
  const update = vi.fn().mockReturnValue({ eq })
  db.from.mockReturnValue({ update })
  return { update, eq, select, maybeSingle }
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
  db.rpc.mockResolvedValue({ data: activity, error: null })
})

describe('useAddActivity', () => {
  it('logs an appointment through append_activity and sets scheduled_for on the row', async () => {
    const chain = mockUpdate({
      data: { ...activity, scheduled_for: '2026-12-05T17:00:00.000Z' },
      error: null,
    })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useAddActivity(), { wrapper: Wrapper })

    let returned: { id: number; scheduled_for?: string | null } | undefined
    await act(async () => {
      returned = await result.current.mutateAsync({
        business_id: 'biz-1',
        type: 'appointment',
        summary: 'Booked the walkthrough',
        occurred_at: '2026-12-02T00:00:00Z',
        scheduled_for: '2026-12-05T17:00:00.000Z',
      })
    })

    expect(db.rpc).toHaveBeenCalledWith('append_activity', {
      p_business_id: 'biz-1',
      p_type: 'appointment',
      p_summary: 'Booked the walkthrough',
      p_occurred_at: '2026-12-02T00:00:00Z',
    })
    expect(db.from).toHaveBeenCalledWith('wpa_activity')
    expect(chain.update).toHaveBeenCalledWith({ scheduled_for: '2026-12-05T17:00:00.000Z' })
    expect(chain.eq).toHaveBeenCalledWith('id', 7)
    expect(returned).toMatchObject({
      id: 7,
      scheduled_for: '2026-12-05T17:00:00.000Z',
    })
  })

  it('does not touch the row when no scheduled time is given', async () => {
    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useAddActivity(), { wrapper: Wrapper })

    let returned: { id: number; scheduled_for?: string | null } | undefined
    await act(async () => {
      returned = await result.current.mutateAsync({
        business_id: 'biz-1',
        type: 'call',
        summary: 'Rang twice',
      })
    })

    expect(db.from).not.toHaveBeenCalled()
    expect(returned).toMatchObject({ id: 7 })
  })

  it('keeps the logged activity when row security refuses the scheduled time', async () => {
    mockUpdate({ data: null, error: new Error('permission denied') })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useAddActivity(), { wrapper: Wrapper })

    let returned: { id: number; scheduled_for?: string | null } | undefined
    await act(async () => {
      returned = await result.current.mutateAsync({
        business_id: 'biz-1',
        type: 'appointment',
        summary: 'Booked the walkthrough',
        scheduled_for: '2026-12-05T17:00:00.000Z',
      })
    })

    // The insert succeeded, so the mutation succeeds without claiming a
    // scheduled date it does not have.
    expect(returned?.id).toBe(7)
    expect(returned?.scheduled_for).toBeUndefined()
  })

  it('surfaces an append_activity error', async () => {
    db.rpc.mockResolvedValue({ data: null, error: new Error('type refused') })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useAddActivity(), { wrapper: Wrapper })

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          business_id: 'biz-1',
          type: 'appointment',
          summary: 'Booked the walkthrough',
        }),
      ).rejects.toThrow('type refused')
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(db.from).not.toHaveBeenCalled()
  })
})
