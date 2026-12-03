import { useAppointments } from '@/hooks/use-outreach-widgets'
import { currentWeekStart, weeksNewestFirst } from '@/lib/outreach-widgets'

// Appointments booked: this week's count as a single figure. The week is the
// Denver Monday, so the row is picked the same way the weekly outreach card
// picks its own. No table and no target sentence.
export default function AppointmentsWidget() {
  const { data, isLoading, error, anchor } = useAppointments()
  const rows = weeksNewestFirst(data ?? [])
  const thisWeek = rows.find((row) => row.week_start === currentWeekStart(anchor))
  const count = thisWeek?.appointments ?? 0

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

  if (rows.length === 0) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <div className="mt-3">
      <p className="font-serif text-[56px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
        {count}
      </p>
      <p className="mt-2 text-xs text-text-tertiary">This week</p>
    </div>
  )
}
