import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'

export type ActivityType =
  | 'call'
  | 'email'
  | 'meeting'
  | 'text'
  | 'action'
  | 'note'
  | 'stage_change'
  | 'appointment'

export interface Activity {
  id: number
  business_id: string
  type: ActivityType
  summary: string
  occurred_at: string
  created_at: string
  // Only set on an appointment logged through the form below. The column
  // ships in 20261202120000_dashboard_schema.sql and is not in
  // database.types.ts yet, so the field is optional here.
  scheduled_for?: string | null
}

// append_activity returns wpa.wpa_activity and does not accept a scheduled
// date. The update below targets the same row after the insert; the table's
// existing row security decides whether it lands. The client reference is
// untyped because scheduled_for is not in database.types.ts yet, the same
// pattern as the dashboard hooks.
const activityDb = supabase as unknown as SupabaseClient

export function useActivity(businessId: string | null) {
  return useQuery<Activity[]>({
    queryKey: queryKeys.activity.byBusiness(businessId),
    enabled: !!businessId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wpa_activity')
        .select('*')
        .eq('business_id', businessId!)
        .order('occurred_at', { ascending: false })
      if (error) throw error
      return (data as Activity[]) ?? []
    },
  })
}

export function useAddActivity() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      business_id,
      type,
      summary,
      occurred_at,
      scheduled_for,
    }: {
      business_id: string
      type: ActivityType
      summary: string
      occurred_at?: string
      scheduled_for?: string
    }) => {
      const { data, error } = await supabase.rpc('append_activity', {
        p_business_id: business_id,
        p_type: type,
        p_summary: summary,
        p_occurred_at: occurred_at ?? new Date().toISOString(),
      })
      if (error) throw error

      const activity = data as Activity
      if (!scheduled_for) return activity

      // append_activity has no scheduled_for parameter, so it is set on the
      // row it just wrote. If row security refuses the update the activity is
      // still logged, and the row keeps scheduled_for unset.
      const { data: updated, error: updateError } = await activityDb
        .from('wpa_activity')
        .update({ scheduled_for })
        .eq('id', activity.id)
        .select('*')
        .maybeSingle()

      if (updateError || !updated) return activity
      return updated as Activity
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.activity.byBusiness(vars.business_id) })
    },
  })
}
