import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useCanReadBooks } from '@/hooks/use-dashboard'

// books.invoices is not in database.types.ts, so the books schema is reached
// through the same untyped client the dashboard layout uses. The read stays
// behind the existing can_read() check: a user who cannot read books must never
// issue this query at all.
const dashboardDb = supabase as unknown as SupabaseClient

// The card may not edit query-keys.ts, so its one key lives next to its reader.
const PAYING_CLIENTS_KEY = ['dashboard', 'paying-clients'] as const

export function useGate() {
  const canRead = useCanReadBooks()
  const canReadBooks = canRead.data === true

  const query = useQuery<number>({
    queryKey: PAYING_CLIENTS_KEY,
    enabled: canReadBooks,
    queryFn: async () => {
      // One collected payment meets the gate. A contract or MRR is not that
      // payment, so only invoices carrying a transaction id count.
      const { count, error } = await dashboardDb
        .schema('books')
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .not('payment_transaction_id', 'is', null)
      if (error) throw error
      return count ?? 0
    },
  })

  return {
    ...query,
    // A user who cannot read books still sees 0 of 1, never a leaked read.
    payingClients: query.data ?? 0,
    isLoading: canRead.isLoading || query.isLoading,
  }
}
