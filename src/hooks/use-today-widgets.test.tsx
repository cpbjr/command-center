// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by one spy, so these tests read what the
// hooks ask for: the view, the columns, and the rows they hand back.
const db = vi.hoisted(() => ({ from: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from } }))

import { useBobActivity, useReviewInbox, useTodayTasks } from './use-today-widgets'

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
})

describe('useTodayTasks', () => {
  it('selects the view and returns the oldest due date first', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          task_id: 3,
          title: 'Due today',
          status: 'todo',
          due_date: '2026-12-02',
          days_overdue: 0,
          company_name: null,
        },
        {
          task_id: 1,
          title: 'Overdue',
          status: 'blocked',
          due_date: '2026-11-29',
          days_overdue: 3,
          company_name: 'Acme Co',
        },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useTodayTasks(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_today_tasks')
    expect(select).toHaveBeenCalledWith(
      'task_id, title, status, due_date, days_overdue, company_name',
    )
    expect(result.current.data?.map((row) => row.task_id)).toEqual([1, 3])
    expect(client.getQueryData(['dashboard', 'today-tasks'])).toEqual(result.current.data)
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useTodayTasks(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})

describe('useReviewInbox', () => {
  it('selects the view and returns the oldest review first', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          task_id: 8,
          title: 'Newer review',
          company_name: 'Beta LLC',
          entered_review_at: '2026-12-01T12:00:00+00:00',
        },
        {
          task_id: 5,
          title: 'Older review',
          company_name: null,
          entered_review_at: '2026-11-20T12:00:00+00:00',
        },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useReviewInbox(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_review_inbox')
    expect(select).toHaveBeenCalledWith(
      'task_id, title, company_name, entered_review_at',
    )
    expect(result.current.data?.map((row) => row.task_id)).toEqual([5, 8])
    expect(client.getQueryData(['dashboard', 'review-inbox'])).toEqual(result.current.data)
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useReviewInbox(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})

describe('useBobActivity', () => {
  it('selects the view and returns the newest rows first', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          activity_id: 2,
          type: 'call',
          summary: 'Older call',
          business_id: 'dash-t1',
          happened_at: '2026-12-01T10:00:00+00:00',
        },
        {
          activity_id: 4,
          type: 'stage_change',
          summary: 'Moved to client',
          business_id: null,
          happened_at: '2026-12-02T10:00:00+00:00',
        },
      ],
      error: null,
    })
    db.from.mockReturnValue({ select })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBobActivity(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.from).toHaveBeenCalledWith('v_bob_activity')
    expect(select).toHaveBeenCalledWith('activity_id, type, summary, business_id, happened_at')
    expect(result.current.data?.map((row) => row.activity_id)).toEqual([4, 2])
    expect(client.getQueryData(['dashboard', 'bob-activity'])).toEqual(result.current.data)
  })

  it('keeps the ten newest rows when the view sends more', async () => {
    const data = Array.from({ length: 14 }, (_, index) => ({
      activity_id: index + 1,
      type: 'call',
      summary: `Bob ${index + 1}`,
      business_id: null,
      happened_at: new Date(Date.UTC(2026, 11, 1, index)).toISOString(),
    }))
    const select = vi.fn().mockResolvedValue({ data, error: null })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBobActivity(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toHaveLength(10)
    expect(result.current.data?.map((row) => row.activity_id)).toEqual([
      14, 13, 12, 11, 10, 9, 8, 7, 6, 5,
    ])
  })

  it('surfaces a read error instead of an empty table', async () => {
    const select = vi.fn().mockResolvedValue({ data: null, error: new Error('no view') })
    db.from.mockReturnValue({ select })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useBobActivity(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toEqual(new Error('no view'))
  })
})
