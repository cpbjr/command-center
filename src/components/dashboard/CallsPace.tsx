import { useSalesWeek } from '@/hooks/use-sales'
import { CALLS_WEEK_TARGET, callsPaceLabel, paceDueToday } from '@/lib/sales'
import { callsFillPercent } from '@/lib/outreach-widgets'
import UnderTenLine from './UnderTenLine'

// The one bar on the Sales tab: this week's calls against the pace due today,
// with the count line and the week target under it. Saturday and Sunday read
// Friday's pace of 15, never more.
export default function CallsPace({ today }: { today: Date }) {
  const { data, isLoading, error } = useSalesWeek(today)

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

  const calls = data?.calls ?? 0
  const due = paceDueToday(today)

  return (
    <div className="mt-3 min-w-0">
      <div
        className="mt-1 h-[220px] w-full overflow-hidden rounded-md bg-cream"
        role="img"
        aria-label={`${calls} calls made of ${due} due today`}
      >
        <div
          className="h-full rounded-r-md bg-pine-deep"
          style={{ width: `${callsFillPercent(calls, due)}%` }}
        />
      </div>
      <p className="mt-3 font-serif text-xl leading-tight text-text-primary">
        {callsPaceLabel(calls, due)}
      </p>
      <p className="mt-1 text-xs text-text-tertiary">Week target {CALLS_WEEK_TARGET}</p>
      <UnderTenLine callsThisWeek={calls} hasWeekRows={data?.hasWeekRows ?? false} />
    </div>
  )
}
