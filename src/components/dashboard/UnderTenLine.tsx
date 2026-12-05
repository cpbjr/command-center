import { underTenLabel } from '@/lib/sales'

// The under-10-a-week line: the same calls count as the pace bar, printed as a
// line rather than a second bar. No activity row this week means the line is
// absent, not "0 under 10".
export default function UnderTenLine({
  callsThisWeek,
  hasWeekRows,
}: {
  callsThisWeek: number
  hasWeekRows: boolean
}) {
  if (!hasWeekRows) return null

  return (
    <p className="mt-2 text-sm">
      <span className="tabular-nums text-text-primary">{callsThisWeek}</span>{' '}
      <span className="text-text-secondary">{underTenLabel(callsThisWeek)}</span>
    </p>
  )
}
