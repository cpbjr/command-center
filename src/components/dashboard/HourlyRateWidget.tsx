import { useHourlyRate } from '@/hooks/use-money-widgets'
import { formatHours, formatMoney, hasHourlyRate } from '@/lib/money-widgets'

// Hourly rate: all-time cash-basis revenue divided by all-time logged work
// hours. With no hours or no revenue the view returns a null rate and the card
// says No data yet. A real 0 is still shown as data.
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
    <div className="mt-3">
      <p className="text-2xl font-semibold tabular-nums text-text-primary">
        {formatMoney(data.hourly_rate)}
      </p>
      <p className="mt-1 text-xs text-text-tertiary">
        <span>{formatMoney(data.revenue)}</span> of revenue across{' '}
        <span>{formatHours(data.hours)}</span> logged
      </p>
    </div>
  )
}
