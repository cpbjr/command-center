import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { denverDate, movementWindow } from '@/lib/crm-widgets'
import { aggregateActivity, buildOpenDeals, OPEN_DEAL_STAGES } from '@/lib/sales'
import type {
  OpenDealActionRow,
  OpenDealBusinessRow,
  OpenDealRow,
  SalesActivityRow,
  SalesAggregateRow,
} from '@/lib/sales'

// wpa.wpa_activity and wpa.wpa_businesses are read through the untyped client
// because stage_changed_at is not in database.types.ts yet. Every result is
// cast to a hand-written row shape before it is used, the same pattern as the
// other dashboard hooks.
const salesDb = supabase as unknown as SupabaseClient

// PostgREST caps a select at 1000 rows. The stop rules count a whole history,
// so the rows are paged until a short page proves the end.
const PAGE_SIZE = 1000

const salesKeys = {
  week: (from: string) => ['sales', 'week', from] as const,
  stops: () => ['sales', 'stops'] as const,
  openDeals: (day: string) => ['sales', 'open-deals', day] as const,
}

export interface SalesWeek {
  calls: number
  hasWeekRows: boolean
}

function denverDayKey(instant: Date): string {
  const { year, month, day } = denverDate(instant)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

async function fetchActivityRows(): Promise<SalesActivityRow[]> {
  const rows: SalesActivityRow[] = []

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await salesDb
      .from('wpa_activity')
      .select('business_id, type')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const page = (data as SalesActivityRow[] | null) ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

async function fetchClientIds(): Promise<string[]> {
  const ids: string[] = []

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await salesDb
      .from('wpa_businesses')
      .select('id')
      .eq('lifecycle_stage', 'client')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const page = ((data as { id: string }[] | null) ?? []).map((row) => row.id)
    ids.push(...page)
    if (page.length < PAGE_SIZE) return ids
  }
}

// This week's calls, and whether the week has any activity at all. Both are
// counts, not lists, so both use count: 'exact' with head: true. The under-10
// line is absent when the week has no rows, which the second count decides.
export function useSalesWeek(now: Date = new Date()) {
  const range = useMemo(() => movementWindow('week', now), [now])

  return useQuery<SalesWeek>({
    queryKey: salesKeys.week(range.from),
    queryFn: async () => {
      const [calls, week] = await Promise.all([
        salesDb
          .from('wpa_activity')
          .select('id', { count: 'exact', head: true })
          .eq('type', 'call')
          .gte('occurred_at', range.from),
        salesDb
          .from('wpa_activity')
          .select('id', { count: 'exact', head: true })
          .gte('occurred_at', range.from),
      ])
      if (calls.error) throw calls.error
      if (week.error) throw week.error
      return { calls: calls.count ?? 0, hasWeekRows: (week.count ?? 0) > 0 }
    },
  })
}

async function fetchActionRows(businessIds: string[]): Promise<OpenDealActionRow[]> {
  const rows: OpenDealActionRow[] = []

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await salesDb
      .from('wpa_activity')
      .select('business_id, summary, occurred_at')
      .eq('type', 'action')
      .in('business_id', businessIds)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const page = (data as OpenDealActionRow[] | null) ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

// Every business's all-time touches and conversations, with clients flagged so
// the fifteen-conversation rule can exclude a business that already closed.
export function useSalesStops() {
  return useQuery<SalesAggregateRow[]>({
    queryKey: salesKeys.stops(),
    queryFn: async () => {
      const [activity, clientIds] = await Promise.all([fetchActivityRows(), fetchClientIds()])
      return aggregateActivity(activity, clientIds)
    },
  })
}

// Open deals: businesses in an open stage that carry a proposed monthly value.
// A zero and a null are dropped by the query and again by buildOpenDeals, so
// the card can never list the whole prospect list. The order is decided by
// buildOpenDeals, not by the two selects.
export function useOpenDeals(now: Date = new Date()) {
  const day = denverDayKey(now)

  return useQuery<OpenDealRow[]>({
    queryKey: salesKeys.openDeals(day),
    queryFn: async () => {
      const { data, error } = await salesDb
        .from('wpa_businesses')
        .select('id, name, lifecycle_stage, stage_changed_at, est_monthly_value')
        .in('lifecycle_stage', OPEN_DEAL_STAGES)
        .gt('est_monthly_value', 0)
      if (error) throw error

      const businesses = (data as OpenDealBusinessRow[] | null) ?? []
      if (businesses.length === 0) return []

      const ids = businesses.map((business) => business.id)
      const actions = await fetchActionRows(ids)
      return buildOpenDeals(businesses, actions, now)
    },
  })
}
