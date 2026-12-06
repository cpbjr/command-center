import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { denverDayKey, denverDayWindow } from '@/lib/calls-today'

// wpa_activity is in database.types.ts, but the count call is built on the same
// untyped client the other dashboard hooks use, so the day filter stays typed
// as plain columns.
const dashboardDb = supabase as unknown as SupabaseClient

/**
 * Calls logged on the current Denver calendar day. The count is asked for by
 * PostgREST with an exact head count (Prefer: count=exact), never by reading
 * rows into a capped select and taking its length.
 */
export function useCallsToday(now: Date = new Date()) {
  const day = denverDayKey(now)
  const window = useMemo(() => denverDayWindow(now), [now])

  return useQuery<number>({
    queryKey: queryKeys.dashboard.callsToday(day),
    queryFn: async () => {
      const { count, error } = await dashboardDb
        .from('wpa_activity')
        .select('id', { count: 'exact', head: true })
        .eq('type', 'call')
        .gte('occurred_at', window.from)
        .lt('occurred_at', window.to)
      if (error) throw error
      return count ?? 0
    },
  })
}
