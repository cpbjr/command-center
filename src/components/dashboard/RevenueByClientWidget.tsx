import { useRevenueByClient } from '@/hooks/use-money-widgets'
import { formatWholeDollars, hasRevenueByClient, sortRevenueByClientRows } from '@/lib/money-widgets'

// Revenue by client: cash-basis revenue per books client, largest first. Only
// clients with revenue appear, and no rows means No data yet.
export default function RevenueByClientWidget() {
  const { data, isLoading, error } = useRevenueByClient()
  const rows = sortRevenueByClientRows(data ?? [])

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

  if (!hasRevenueByClient(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Revenue by client, largest first</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Client
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Revenue
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.client_name}-${index}`} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {row.client_name}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.revenue)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
