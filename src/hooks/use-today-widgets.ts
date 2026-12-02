import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import {
  sortBobActivityRows,
  sortReviewInboxRows,
  sortTodayTaskRows,
} from '@/lib/today-widgets'
import type { BobActivityRow, ReviewInboxRow, TodayTaskRow } from '@/lib/today-widgets'

// wpa.v_today_tasks, wpa.v_review_inbox and wpa.v_bob_activity ship in
// 20261202400000_d5_today_widgets.sql but are not in database.types.ts yet, so
// these client references are untyped. Every result is cast to a hand-written
// row shape before it is used. Same pattern as use-money-widgets.ts.
const dashboardDb = supabase as unknown as SupabaseClient

// All three views read wpa only, so the catalog marks the cards as not
// requiring books. There is no books gate here on purpose: every signed-in user
// gets these cards, the same way the CRM widget hooks do.

// The view already orders oldest due date first and caps the Bob card at ten.
// The sort helpers sort again so the card and its test read the same rows in
// the same order whatever order the view returns.
export function useTodayTasks() {
  return useQuery<TodayTaskRow[]>({
    queryKey: queryKeys.dashboard.todayTasks(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_today_tasks')
        .select('task_id, title, status, due_date, days_overdue, company_name')
      if (error) throw error
      return sortTodayTaskRows((data as TodayTaskRow[] | null) ?? [])
    },
  })
}

export function useReviewInbox() {
  return useQuery<ReviewInboxRow[]>({
    queryKey: queryKeys.dashboard.reviewInbox(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_review_inbox')
        .select('task_id, title, company_name, entered_review_at')
      if (error) throw error
      return sortReviewInboxRows((data as ReviewInboxRow[] | null) ?? [])
    },
  })
}

export function useBobActivity() {
  return useQuery<BobActivityRow[]>({
    queryKey: queryKeys.dashboard.bobActivity(),
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_bob_activity')
        .select('activity_id, type, summary, business_id, happened_at')
      if (error) throw error
      return sortBobActivityRows((data as BobActivityRow[] | null) ?? [])
    },
  })
}
