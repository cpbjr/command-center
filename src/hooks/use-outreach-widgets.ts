import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { denverDate } from '@/lib/crm-widgets'
import { outreachWindow } from '@/lib/outreach-widgets'
import type { AppointmentsRow, DashboardTargetRow, WeeklyOutreachRow } from '@/lib/outreach-widgets'

// wpa.f_weekly_outreach, wpa.f_appointments and wpa.dashboard_targets ship in
// 20261202180000_d3a_outreach_widgets.sql but are not in database.types.ts
// yet, so these client references are untyped. Every result is cast to a
// hand-written row shape before it is used. Same pattern as use-crm-widgets.ts.
const dashboardDb = supabase as unknown as SupabaseClient

// How often the shared clock looks for a new Denver calendar day. A minute is
// finer than any card needs and cheap enough to keep mounted.
const DENVER_DAY_CHECK_MS = 60 * 1000

// A Denver calendar day as YYYY-MM-DD. Two instants on the same Denver day
// share this key, which is what keeps the anchor (and the query key) still.
function denverDayKey(instant: Date): string {
  const { year, month, day } = denverDate(instant)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

type DenverDayListener = () => void

// One clock for every card. Listeners are told only when the Denver calendar
// day moves, so the window and the query key stay put on every other check.
const denverDayListeners = new Set<DenverDayListener>()
let denverDayTimer: ReturnType<typeof setInterval> | null = null
let denverDayTimerKey: string | null = null

function watchDenverDay(listener: DenverDayListener): () => void {
  denverDayListeners.add(listener)

  if (denverDayTimer === null) {
    denverDayTimerKey = denverDayKey(new Date())
    denverDayTimer = setInterval(() => {
      const key = denverDayKey(new Date())
      if (key === denverDayTimerKey) return
      denverDayTimerKey = key
      denverDayListeners.forEach((entry) => entry())
    }, DENVER_DAY_CHECK_MS)
  }

  return () => {
    denverDayListeners.delete(listener)
    if (denverDayListeners.size > 0 || denverDayTimer === null) return
    clearInterval(denverDayTimer)
    denverDayTimer = null
    denverDayTimerKey = null
  }
}

// The one clock the cards work from: a Date that only moves when the Denver
// calendar day changes. A caller that hands in a clock owns it, so tests can
// pin the day.
function useDenverDayAnchor(now?: Date): Date {
  const [anchor, setAnchor] = useState(() => now ?? new Date())

  useEffect(() => {
    if (now) return
    return watchDenverDay(() => {
      const next = new Date()
      setAnchor((current) => (denverDayKey(current) === denverDayKey(next) ? current : next))
    })
  }, [now])

  return now ?? anchor
}

// The anchor is returned to the card so the week it reads and the window it
// asked for come from the same Date. Without that, a mount-time window and a
// per-render `new Date()` in the card disagree across a week boundary.
export function useWeeklyOutreach(now?: Date) {
  const anchor = useDenverDayAnchor(now)
  const range = useMemo(() => outreachWindow(anchor), [anchor])

  const query = useQuery<WeeklyOutreachRow[]>({
    queryKey: queryKeys.dashboard.weeklyOutreach(range.from, range.to),
    queryFn: async () => {
      const { data, error } = await dashboardDb.rpc('f_weekly_outreach', {
        from_date: range.from,
        to_date: range.to,
      })
      if (error) throw error
      return (data as WeeklyOutreachRow[] | null) ?? []
    },
  })

  return { ...query, anchor }
}

export function useAppointments(now?: Date) {
  const anchor = useDenverDayAnchor(now)
  const range = useMemo(() => outreachWindow(anchor), [anchor])

  const query = useQuery<AppointmentsRow[]>({
    queryKey: queryKeys.dashboard.appointments(range.from, range.to),
    queryFn: async () => {
      const { data, error } = await dashboardDb.rpc('f_appointments', {
        from_date: range.from,
        to_date: range.to,
      })
      if (error) throw error
      return (data as AppointmentsRow[] | null) ?? []
    },
  })

  return { ...query, anchor }
}

// wpa.dashboard_targets is readable by every signed-in user. Writes are not
// part of this card, so this hook only selects.
export function useDashboardTargets() {
  return useQuery<DashboardTargetRow[]>({
    queryKey: queryKeys.dashboard.targets(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('dashboard_targets')
        .select('key, value')
      if (error) throw error
      return (data as DashboardTargetRow[] | null) ?? []
    },
  })
}
