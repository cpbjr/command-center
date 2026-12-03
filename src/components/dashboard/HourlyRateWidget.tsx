import { useHourlyRate } from '@/hooks/use-money-widgets'
import { formatWholeDollars, hasHourlyRate } from '@/lib/money-widgets'

// Hourly rate: the rate alone as the whole card. With no hours or no revenue
// the view returns a null rate and the card says No data yet. A real 0 is
// still shown as data.
export default function HourlyRateWidget() {
  const { data, isLoading, error } = useHourlyRate()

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

  if (!hasHourlyRate(data)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <p className="mt-3 font-serif text-[56px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
      {formatWholeDollars(data.hourly_rate)}
    </p>
  )
}
