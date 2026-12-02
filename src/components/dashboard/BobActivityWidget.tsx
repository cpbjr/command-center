import { useBobActivity } from '@/hooks/use-today-widgets'
import {
  activityTypeLabel,
  formatDenverDate,
  hasBobActivity,
  sortBobActivityRows,
} from '@/lib/today-widgets'

// Bob activity: the ten newest activity rows Bob recorded, newest first, with
// the type, the summary and the Denver date. No rows means No data yet.
export default function BobActivityWidget() {
  const { data, isLoading, error } = useBobActivity()
  const rows = sortBobActivityRows(data ?? [])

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

  if (!hasBobActivity(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Bob's ten most recent activity entries, newest first</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Type
          </th>
          <th scope="col" className="py-1 font-medium">
            Activity
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Date
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.activity_id} className="border-b border-border-subtle last:border-0">
            <td className="py-1 whitespace-nowrap text-text-secondary">
              {activityTypeLabel(row.type)}
            </td>
            <th scope="row" className="py-1 text-left font-normal text-text-primary">
              {row.summary ?? 'No summary'}
            </th>
            <td className="py-1 text-right whitespace-nowrap text-text-secondary">
              {formatDenverDate(row.happened_at)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
