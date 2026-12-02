import { useMrr } from '@/hooks/use-money-widgets'
import { formatMoney, hasMrr } from '@/lib/money-widgets'

// Monthly recurring revenue: the one number from wpa.v_mrr. A real 0 prints as
// $0.00, not as an empty state.
export default function MrrWidget() {
  const { data, isLoading, error } = useMrr()

  if (isLoading) {
    return <p className="mt-3 text-sm text-text-tertiary">Loading...</p>
  }

  if (error) {
    return (
      <p role="alert" className="mt-3 text-sm text-destructive">
        Could not load this card.
      </p>
    )
  }

  if (!hasMrr(data)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <div className="mt-3">
      <p className="text-2xl font-semibold tabular-nums text-text-primary">{formatMoney(data.mrr)}</p>
      <p className="mt-1 text-xs text-text-tertiary">Active contracts, per month</p>
    </div>
  )
}
