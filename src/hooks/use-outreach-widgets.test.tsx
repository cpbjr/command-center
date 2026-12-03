// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by two spies, so these tests read what the
// hooks ask for: the table, the columns, the RPC name and its date arguments.
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from, rpc: db.rpc } }))

import { currentWeekStart, outreachWindow } from '@/lib/outreach-widgets'

import { useAppointments, useDashboardTargets, useWeeklyOutreach } from './use-outreach-widgets'
import WeeklyOutreachWidget from '@/components/dashboard/WeeklyOutreachWidget'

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

// The clock both cards read. Sunday 2026-12-06 is the last Denver day of the
// week that starts 2026-11-30. Monday 2026-12-07 starts the next week.
const SUNDAY_MORNING = new Date('2026-12-06T09:00:00-07:00')
// 30 seconds before midnight, so the midnight crossing and the hook's
// once-a-minute day check do not land on the same tick.
const SUNDAY_LAST_HALF_MINUTE = new Date('2026-12-06T23:59:30-07:00')
const DAY_CHECK_MS = 60 * 1000

function flush() {
  return act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
}

describe('the Denver day anchor', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('moves the outreach window and the week it reads when the Denver day crosses the week boundary', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SUNDAY_LAST_HALF_MINUTE)
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useWeeklyOutreach(), { wrapper: Wrapper })
    await flush()

    // Sunday: the window ends today and the card is on the week of Nov 30.
    expect(db.rpc).toHaveBeenCalledWith('f_weekly_outreach', {
      from_date: '2026-10-12',
      to_date: '2026-12-06',
    })
    expect(currentWeekStart(result.current.anchor)).toBe('2026-11-30')

    // The Denver day crosses midnight. The hook must move its anchor and ask
    // for the new day without a reload.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DAY_CHECK_MS)
    })

    expect(db.rpc).toHaveBeenLastCalledWith('f_weekly_outreach', {
      from_date: '2026-10-19',
      to_date: '2026-12-07',
    })
    expect(outreachWindow(result.current.anchor)).toEqual({
      from: '2026-10-19',
      to: '2026-12-07',
    })
    expect(currentWeekStart(result.current.anchor)).toBe('2026-12-07')
  })

  it('moves the appointments window on the same Denver day', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SUNDAY_LAST_HALF_MINUTE)
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useAppointments(), { wrapper: Wrapper })
    await flush()

    expect(db.rpc).toHaveBeenCalledWith('f_appointments', {
      from_date: '2026-10-12',
      to_date: '2026-12-06',
    })
    expect(currentWeekStart(result.current.anchor)).toBe('2026-11-30')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DAY_CHECK_MS)
    })

    expect(db.rpc).toHaveBeenLastCalledWith('f_appointments', {
      from_date: '2026-10-19',
      to_date: '2026-12-07',
    })
    expect(currentWeekStart(result.current.anchor)).toBe('2026-12-07')
  })

  it('does not change the query key when the clock stays on the same Denver day', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SUNDAY_MORNING)
    db.rpc.mockResolvedValue({ data: [], error: null })

    const { client, Wrapper } = makeWrapper()
    const { result } = renderHook(() => useWeeklyOutreach(), { wrapper: Wrapper })
    await flush()

    const firstAnchor = result.current.anchor
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DAY_CHECK_MS * 3)
    })

    expect(db.rpc).toHaveBeenCalledTimes(1)
    expect(result.current.anchor).toBe(firstAnchor)
    expect(
      client.getQueryData(['dashboard', 'weekly-outreach', '2026-10-12', '2026-12-06']),
    ).toEqual([])
  })

  it('makes WeeklyOutreachWidget read the hook anchor instead of its own Date', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SUNDAY_LAST_HALF_MINUTE)

    const rows = [
      { week_start: '2026-11-30', first_touches: 0, total_touches: 6, calls: 6 },
      { week_start: '2026-12-07', first_touches: 0, total_touches: 9, calls: 9 },
    ]
    db.rpc.mockImplementation(async (name: string) =>
      name === 'f_weekly_outreach' ? { data: rows, error: null } : { data: [], error: null },
    )
    db.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [{ key: 'weekly_calls', value: 15 }],
        error: null,
      }),
    })

    const { Wrapper } = makeWrapper()
    render(<WeeklyOutreachWidget />, { wrapper: Wrapper })
    await flush()

    // Sunday: the week is Nov 30 and the pace has run the full five weekdays.
    expect(screen.getByText('6 of 15 due today')).toBeTruthy()

    // The clock is Monday now, but the hook has not moved its anchor yet, so
    // the card must keep reading the Sunday week. Its own Date would jump to
    // the new week and print the Monday row.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45 * 1000)
    })
    expect(screen.getByText('6 of 15 due today')).toBeTruthy()

    // Once the day check fires, the hook anchor moves and the card reads the
    // new Monday and the Monday pace.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 1000)
    })
    await flush()
    expect(screen.getByText('9 of 3 due today')).toBeTruthy()
  })
})
