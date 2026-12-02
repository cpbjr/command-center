// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by two spies, so these tests read what the
// hooks ask for: the view, the columns, and the one row shape.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { useLeadSources, usePipelineValue, useSalesCycle } from './use-pipeline-widgets'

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

describe('useLeadSources', () => {
  it('selects the view and returns the biggest source first', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { source: 'Referral', companies: 3, clients: 1 },
        { source: 'Google', companies: 5, clients: 2 },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useLeadSources(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_lead_sources')
    expect(select).toHaveBeenCalledWith('source, companies, clients')
    expect(result.current.data?.map((row) => row.source)).toEqual(['Google', 'Referral'])
    expect(client.getQueryData(['dashboard', 'lead-sources'])).toEqual(result.current.data)
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useLeadSources(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})

describe('useSalesCycle', () => {
  it('selects the four measures and returns the single row', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          avg_days_to_appointment: 8,
          avg_days_to_client: 12,
          companies_with_appointment: 4,
          companies_to_client: 2,
        },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useSalesCycle(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_sales_cycle')
    expect(select).toHaveBeenCalledWith(
      'avg_days_to_appointment, avg_days_to_client, companies_with_appointment, companies_to_client',
    )
    expect(result.current.data?.avg_days_to_client).toBe(12)
    expect(client.getQueryData(['dashboard', 'sales-cycle'])).toEqual(result.current.data)
  })

  it('returns null when the view has no row', async () => {
    const select = vi.fn().mockResolvedValue({ data: [], error: null })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useSalesCycle(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })
})

describe('usePipelineValue', () => {
  it('selects the view and returns the open stages in pipeline order', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        { stage: 'lead', companies: 3, est_monthly_value: 1000 },
        { stage: 'identified', companies: 2, est_monthly_value: 2250 },
        { stage: 'new_prospect', companies: 1, est_monthly_value: null },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => usePipelineValue(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_pipeline_value')
    expect(select).toHaveBeenCalledWith('stage, companies, est_monthly_value')
    expect(result.current.data?.map((row) => row.stage)).toEqual([
      'identified',
      'new_prospect',
      'lead',
    ])
    expect(client.getQueryData(['dashboard', 'pipeline-value'])).toEqual(result.current.data)
  })

  it('surfaces a read error', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('denied') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => usePipelineValue(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
