import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '@/lib/query-keys'
import { useCanReadBooks } from '@/hooks/use-dashboard'
import { sortExpenseRows, sortOverdueInvoiceRows, sortPnlRows, sortRevenueByClientRows } from '@/lib/money-widgets'
import type {
  CashRunwayRow,
  ExpenseRow,
  HourlyRateRow,
  MrrRow,
  OverdueInvoiceRow,
  PnlRow,
  RevenueByClientRow,
} from '@/lib/money-widgets'

// wpa.v_pnl, wpa.v_expenses and wpa.v_mrr ship in
// 20261202220000_d4a_money_widgets.sql but are not in database.types.ts yet,
// so these client references are untyped. Every result is cast to a
// hand-written row shape before it is used. Same pattern as
// use-pipeline-widgets.ts.
const dashboardDb = supabase as unknown as SupabaseClient

// pnl and expenses are gated on books.can_read() because their views read
// books. The layout already drops those cards when the check is false, but the
// hook is the backstop: a user who cannot read books must never issue the read
// at all. React Query keeps the query idle while the check is not true.
function useCanReadBooksGate(): boolean {
  return useCanReadBooks().data === true
}

export function usePnl() {
  const enabled = useCanReadBooksGate()

  return useQuery<PnlRow[]>({
    queryKey: queryKeys.dashboard.pnl(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_pnl')
        .select('month, revenue, expenses, net, owed_to_owner')
      if (error) throw error
      // The view already orders newest first. Sorting here too keeps the card
      // and its test reading the same rows in the same order.
      return sortPnlRows((data as PnlRow[] | null) ?? [])
    },
  })
}

export function useExpenses() {
  const enabled = useCanReadBooksGate()

  return useQuery<ExpenseRow[]>({
    queryKey: queryKeys.dashboard.expenses(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_expenses')
        .select('month, category, amount')
      if (error) throw error
      return sortExpenseRows((data as ExpenseRow[] | null) ?? [])
    },
  })
}

// The view returns exactly one row. An empty result becomes null, and the card
// shows its empty state. A real 0 is kept as 0.
// wpa.v_mrr reads wpa.wpa_contracts only, so the catalog marks the card as not
// requiring books. Any signed-in user can read it, and the hook fetches for all
// of them, the same way the CRM widget hooks do.
export function useMrr() {
  return useQuery<MrrRow | null>({
    queryKey: queryKeys.dashboard.mrr(),
    queryFn: async () => {
      const { data, error } = await dashboardDb.from('v_mrr').select('mrr')
      if (error) throw error
      const rows = (data as MrrRow[] | null) ?? []
      return rows[0] ?? null
    },
  })
}

// wpa.v_cash_runway reads books, so it is gated like pnl and expenses. The view
// returns one row for a books member and no row for anyone else.
export function useCashRunway() {
  const enabled = useCanReadBooksGate()

  return useQuery<CashRunwayRow | null>({
    queryKey: queryKeys.dashboard.cashRunway(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_cash_runway')
        .select('cash, burn_3mo, runway_months')
      if (error) throw error
      const rows = (data as CashRunwayRow[] | null) ?? []
      return rows[0] ?? null
    },
  })
}

// wpa.v_revenue_by_client reads books, so it is gated. The view already orders
// largest revenue first. Sorting here too keeps the card and its test reading
// the same rows in the same order.
export function useRevenueByClient() {
  const enabled = useCanReadBooksGate()

  return useQuery<RevenueByClientRow[]>({
    queryKey: queryKeys.dashboard.revenueByClient(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_revenue_by_client')
        .select('client_name, revenue')
      if (error) throw error
      return sortRevenueByClientRows((data as RevenueByClientRow[] | null) ?? [])
    },
  })
}

// wpa.v_hourly_rate reads books, so it is gated. One row, or null when the
// view returns nothing.
export function useHourlyRate() {
  const enabled = useCanReadBooksGate()

  return useQuery<HourlyRateRow | null>({
    queryKey: queryKeys.dashboard.hourlyRate(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_hourly_rate')
        .select('revenue, hours, hourly_rate')
      if (error) throw error
      const rows = (data as HourlyRateRow[] | null) ?? []
      return rows[0] ?? null
    },
  })
}

// wpa.v_overdue_invoices reads books, so it is gated. The view already orders
// oldest due date first. Sorting here too keeps the card deterministic.
export function useOverdueInvoices() {
  const enabled = useCanReadBooksGate()

  return useQuery<OverdueInvoiceRow[]>({
    queryKey: queryKeys.dashboard.overdueInvoices(),
    enabled,
    queryFn: async () => {
      const { data, error } = await dashboardDb
        .from('v_overdue_invoices')
        .select('invoice_number, client_name, total, due_date, days_overdue')
      if (error) throw error
      return sortOverdueInvoiceRows((data as OverdueInvoiceRow[] | null) ?? [])
    },
  })
}
