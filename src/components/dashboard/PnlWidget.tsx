import { usePnl } from '@/hooks/use-money-widgets'
import { formatMonth, formatWholeDollars, hasPnl, sortPnlRows } from '@/lib/money-widgets'

// Profit and loss: one row per month with activity. Revenue, expenses, net and
// the owner-paid share as "Owed to you". A negative net prints plainly.
export default function PnlWidget() {
  const { data, isLoading, error } = usePnl()
  const rows = sortPnlRows(data ?? [])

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

  if (!hasPnl(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Monthly revenue, expenses, net and owner-paid costs</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Month
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Revenue
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Expenses
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Net
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Owed to you
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.month} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {formatMonth(row.month)}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.revenue)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {formatWholeDollars(row.expenses)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.net)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {formatWholeDollars(row.owed_to_owner)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
