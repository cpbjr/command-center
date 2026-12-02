import { useDashboardTargets, useWeeklyOutreach } from '@/hooks/use-outreach-widgets'
import {
  WEEKLY_FIRST_TOUCHES_TARGET_KEY,
  formatWeekStart,
  hasOutreach,
  targetComparison,
  targetValue,
  weeksNewestFirst,
} from '@/lib/outreach-widgets'

// Weekly outreach: first touches and all touches for the current week and the
// seven before it, against the weekly first-touch target. A table of text, not
// a chart, so the card is readable by a person and by a browser agent.
export default function WeeklyOutreachWidget() {
  const { data, isLoading, error } = useWeeklyOutreach()
  const { data: targets, isLoading: targetsLoading, error: targetsError } = useDashboardTargets()

  const rows = weeksNewestFirst(data ?? [])
  const target = targetValue(targets ?? [], WEEKLY_FIRST_TOUCHES_TARGET_KEY)
  const loading = isLoading || targetsLoading
  const failed = Boolean(error || targetsError)

  return (
    <div className="mt-3">
      <p className="text-xs text-text-tertiary">
        First touches per Denver week, Monday start. Target is{' '}
        {target === null ? 'not set' : `${target} first touches a week`}.
      </p>

      {loading && <p className="mt-3 text-sm text-text-tertiary">Loading...</p>}

      {failed && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not load this card.
        </p>
      )}

      {!loading && !failed && !hasOutreach(rows) && (
        <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
      )}

      {!loading && !failed && hasOutreach(rows) && (
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">
            First touches and total touches per week against the weekly target
          </caption>
          <thead>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
              <th scope="col" className="py-1 font-medium">
                Week
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                First touches
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Total touches
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Target
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Against target
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.week_start} className="border-b border-border-subtle last:border-0">
                <th scope="row" className="py-1 text-left font-normal text-text-primary">
                  {formatWeekStart(row.week_start)}
                </th>
                <td className="py-1 text-right tabular-nums text-text-secondary">
                  {row.first_touches}
                </td>
                <td className="py-1 text-right tabular-nums text-text-secondary">
                  {row.total_touches}
                </td>
                <td className="py-1 text-right tabular-nums text-text-secondary">
                  {target === null ? 'Not set' : target}
                </td>
                <td className="py-1 text-right text-text-secondary">
                  {targetComparison(row.first_touches, target)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
