import { useMrr } from '@/hooks/use-money-widgets'
import { formatWholeDollars, hasMrr } from '@/lib/money-widgets'

// Monthly recurring revenue: the one number from wpa.v_mrr, as the whole card.
// This card prints whole dollars, so a real 0 is $0, not $0.00 and not an empty
// state. No caption. Every other money card keeps its cents.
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
    <p className="mt-3 font-serif text-[56px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
      {formatWholeDollars(data.mrr)}
    </p>
  )
}
