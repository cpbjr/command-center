import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import {
  DEFAULT_QUIET_LEAD_DAYS,
  movementWindow,
  sortStageBoard,
} from '@/lib/crm-widgets'
import type {
  MovementPeriod,
  QuietLeadRow,
  StageBoardRow,
  StageMovementRow,
} from '@/lib/crm-widgets'

// wpa.v_stage_board and the two CRM functions ship in
// 20261202160000_d2_crm_widgets.sql but are not in database.types.ts yet, so
// this one client reference is untyped. Every result is cast to a hand-written
// row shape before it is used. Same pattern as use-dashboard.ts.
const dashboardDb = supabase as unknown as SupabaseClient

export function useStageBoard() {
  return useQuery<StageBoardRow[]>({
    queryKey: queryKeys.dashboard.stageBoard(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_stage_board')
        .select('stage, company_count')
      if (error) throw error
      // The table order is the pipeline order, decided here so the card and the
      // test read the same rows in the same order.
      return sortStageBoard((data as StageBoardRow[] | null) ?? [])
    },
  })
}

// The window is anchored to when the card mounted, not to every render, so the
// query key (and the fetch) does not change on each paint. A page reload picks
// up a new anchor.
export function useStageMovement(period: MovementPeriod, now?: Date) {
  const [anchor] = useState(() => now ?? new Date())
  const range = useMemo(() => movementWindow(period, anchor), [period, anchor])

  return useQuery<StageMovementRow[]>({
    queryKey: queryKeys.dashboard.stageMovement(range.from, range.to),
    queryFn: async () => {
      const { data, error } = await dashboardDb.rpc('f_stage_movement', {
        from_ts: range.from,
        to_ts: range.to,
      })
      if (error) throw error
      return (data as StageMovementRow[] | null) ?? []
    },
  })
}

export function useQuietLeads(days: number = DEFAULT_QUIET_LEAD_DAYS) {
  return useQuery<QuietLeadRow[]>({
    queryKey: queryKeys.dashboard.quietLeads(days),
    queryFn: async () => {
      const { data, error } = await dashboardDb.rpc('f_quiet_leads', { days })
      if (error) throw error
      return (data as QuietLeadRow[] | null) ?? []
    },
  })
}
