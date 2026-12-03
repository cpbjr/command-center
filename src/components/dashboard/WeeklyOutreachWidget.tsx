import { useDashboardTargets, useWeeklyOutreach } from '@/hooks/use-outreach-widgets'
import {
  WEEKLY_CALLS_TARGET_KEY,
  callsFillPercent,
  callsPaceLabel,
  callsPaceToDate,
  currentWeekStart,
  targetValue,
  weeksNewestFirst,
} from '@/lib/outreach-widgets'

// The plan v3 target is three calls on each weekday, so a full week is 15.
// This is the label the card prints, not the pace the bar fills to.
const DEFAULT_WEEK_TARGET = 15

// Weekly outreach: one bar for this week's calls against the pace to date,
// with the counts in a line underneath. The track ends at the pace due, not at
// the full week, so a Thursday shows progress through Thursday. No chart
// library and no table, so a person and a browser agent read the same thing.
export default function WeeklyOutreachWidget() {
  const { data, isLoading, error, anchor } = useWeeklyOutreach()
  const { data: targets, isLoading: targetsLoading, error: targetsError } = useDashboardTargets()

  const rows = weeksNewestFirst(data ?? [])
  const callsTarget = targetValue(targets ?? [], WEEKLY_CALLS_TARGET_KEY)
  const weekTarget = callsTarget ?? DEFAULT_WEEK_TARGET
  const pace = callsPaceToDate(anchor)
  const thisWeek = rows.find((row) => row.week_start === currentWeekStart(anchor))
  const calls = thisWeek?.calls ?? 0
  const loading = isLoading || targetsLoading
  const failed = Boolean(error || targetsError)

  return (
    <div className="mt-3">
      {loading && <p className="mt-1 text-sm text-text-tertiary">Loading...</p>}

      {failed && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          Could not load this card.
        </p>
      )}

      {!loading && !failed && (
        <>
          <div
            className="mt-1 h-[220px] w-full overflow-hidden rounded-md bg-cream"
            role="img"
            aria-label={`${calls} calls made of ${pace} due today`}
          >
            <div
              className="h-full rounded-r-md bg-pine-deep"
              style={{ width: `${callsFillPercent(calls, pace)}%` }}
            />
          </div>
          <p className="mt-3 font-serif text-xl leading-tight text-text-primary">
            {callsPaceLabel(calls, pace)}
          </p>
          <p className="mt-1 text-xs text-text-tertiary">Week target {weekTarget}</p>
        </>
      )}
    </div>
  )
}
