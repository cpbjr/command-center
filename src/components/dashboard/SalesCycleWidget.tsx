import { useSalesCycle } from '@/hooks/use-pipeline-widgets'
import { formatDays } from '@/lib/pipeline-widgets'

// Sales cycle: average days from a company's first touch to its first
// appointment, and to its arrival as a client, with the company counts behind
// each average. A null measure says "No data yet" instead of 0.
export default function SalesCycleWidget() {
  const { data: row, isLoading, error } = useSalesCycle()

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

  if (!row) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">
        Average days from first touch to appointment and to client
      </caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Measure
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Value
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-border-subtle">
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            First touch to appointment
          </th>
          <td className="py-1 text-right tabular-nums text-text-primary">
            {formatDays(row.avg_days_to_appointment)}
          </td>
        </tr>
        <tr className="border-b border-border-subtle">
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            First touch to client
          </th>
          <td className="py-1 text-right tabular-nums text-text-primary">
            {formatDays(row.avg_days_to_client)}
          </td>
        </tr>
        <tr className="border-b border-border-subtle">
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            Companies with an appointment
          </th>
          <td className="py-1 text-right tabular-nums text-text-secondary">
            {row.companies_with_appointment}
          </td>
        </tr>
        <tr>
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            Companies to client
          </th>
          <td className="py-1 text-right tabular-nums text-text-secondary">
            {row.companies_to_client}
          </td>
        </tr>
      </tbody>
    </table>
  )
}
