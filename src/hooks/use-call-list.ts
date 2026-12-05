import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { CALL_LIST_LIMIT, denverDateKey, pickCalls } from '@/lib/call-list'
import type { CallCandidate } from '@/lib/call-list'

// wpa_businesses and wpa_activity are read through the untyped client for the
// three hand-picked columns each, the same pattern as the other dashboard hooks.
const dashboardDb = supabase as unknown as SupabaseClient

interface LeadRow {
  id: string
  name: string | null
  phone: string | null
  lifecycle_stage: string
  created_at: string | null
}

interface ActivityRow {
  business_id: string
  occurred_at: string | null
}

export const CALL_LIST_STAGES: string[] = ['lead', 'new_prospect']

export function useCallList(today: Date = new Date()) {
  const day = denverDateKey(today)

  return useQuery<CallCandidate[]>({
    queryKey: ['dashboard', 'call-list', day],
    queryFn: async () => {
      // Only lead-like stages, and only the columns the rule needs.
      const { data: leads, error: leadsError } = await dashboardDb
        .from('wpa_businesses')
        .select('id, name, phone, lifecycle_stage, created_at')
        .in('lifecycle_stage', CALL_LIST_STAGES)
      if (leadsError) throw leadsError

      const withPhone = ((leads as LeadRow[] | null) ?? []).filter((lead) =>
        Boolean(lead.phone?.trim()),
      )
      if (withPhone.length === 0) return []

      // The last activity date for that set. Newest first, so the first row
      // seen for a business is its last touch.
      const ids = withPhone.map((lead) => lead.id)
      const { data: activity, error: activityError } = await dashboardDb
        .from('wpa_activity')
        .select('business_id, occurred_at')
        .in('business_id', ids)
        .order('occurred_at', { ascending: false })
      if (activityError) throw activityError

      const lastTouch = new Map<string, string>()
      for (const row of (activity as ActivityRow[] | null) ?? []) {
        if (row.business_id && row.occurred_at && !lastTouch.has(row.business_id)) {
          lastTouch.set(row.business_id, row.occurred_at)
        }
      }

      const candidates: CallCandidate[] = withPhone.map((lead) => ({
        id: lead.id,
        name: lead.name ?? '',
        phone: lead.phone,
        createdAt: lead.created_at,
        lastTouchedOn: lastTouch.get(lead.id) ?? null,
      }))

      return pickCalls(candidates, today).slice(0, CALL_LIST_LIMIT)
    },
  })
}
