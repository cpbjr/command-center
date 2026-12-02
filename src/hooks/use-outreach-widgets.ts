import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { outreachWindow } from '@/lib/outreach-widgets'
import type { AppointmentsRow, DashboardTargetRow, WeeklyOutreachRow } from '@/lib/outreach-widgets'

// wpa.f_weekly_outreach, wpa.f_appointments and wpa.dashboard_targets ship in
// 20261202180000_d3a_outreach_widgets.sql but are not in database.types.ts
// yet, so these client references are untyped. Every result is cast to a
// hand-written row shape before it is used. Same pattern as use-crm-widgets.ts.
const dashboardDb = supabase as unknown as SupabaseClient

// The window is anchored to when the card mounted, not to every render, so the
// query key (and the fetch) does not change on each paint. A page reload picks
// up a new anchor.
export function useWeeklyOutreach(now?: Date) {
  const [anchor] = useState(() => now ?? new Date())
  const range = useMemo(() => outreachWindow(anchor), [anchor])

  return useQuery<WeeklyOutreachRow[]>({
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
}

export function useAppointments(now?: Date) {
  const [anchor] = useState(() => now ?? new Date())
  const range = useMemo(() => outreachWindow(anchor), [anchor])

  return useQuery<AppointmentsRow[]>({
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
