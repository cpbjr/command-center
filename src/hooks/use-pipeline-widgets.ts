import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { sortLeadSources, sortPipelineStages } from '@/lib/pipeline-widgets'
import type { LeadSourceRow, PipelineValueRow, SalesCycleRow } from '@/lib/pipeline-widgets'

// wpa.v_lead_sources, wpa.v_sales_cycle and wpa.v_pipeline_value ship in
// 20261202200000_d3b_pipeline_widgets.sql but are not in database.types.ts yet,
// so these client references are untyped. Every result is cast to a
// hand-written row shape before it is used. Same pattern as use-crm-widgets.ts.
const dashboardDb = supabase as unknown as SupabaseClient

export function useLeadSources() {
  return useQuery<LeadSourceRow[]>({
    queryKey: queryKeys.dashboard.leadSources(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_lead_sources')
        .select('source, companies, clients')
      if (error) throw error
      // The table order is the card's order, decided here so the card and the
      // test read the same rows in the same order.
      return sortLeadSources((data as LeadSourceRow[] | null) ?? [])
    },
  })
}

// The view returns exactly one row. An empty result (no row at all) becomes
// null, and the card shows its empty state.
export function useSalesCycle() {
  return useQuery<SalesCycleRow | null>({
    queryKey: queryKeys.dashboard.salesCycle(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_sales_cycle')
        .select(
          'avg_days_to_appointment, avg_days_to_client, companies_with_appointment, companies_to_client',
        )
      if (error) throw error
      const rows = (data as SalesCycleRow[] | null) ?? []
      return rows[0] ?? null
    },
  })
}

export function usePipelineValue() {
  return useQuery<PipelineValueRow[]>({
    queryKey: queryKeys.dashboard.pipelineValue(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_pipeline_value')
        .select('stage, companies, est_monthly_value')
      if (error) throw error
      return sortPipelineStages((data as PipelineValueRow[] | null) ?? [])
    },
  })
}
