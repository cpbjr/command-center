import { useStageBoard } from '@/hooks/use-crm-widgets'
import { sortStageBoard, stageBoardTotal, stageLabel } from '@/lib/crm-widgets'

// Stage board: one row per lifecycle stage with the number of companies in it.
// Text first, so the figures read without any chart.
export default function StageBoardWidget() {
  const { data, isLoading, error } = useStageBoard()
  const rows = sortStageBoard(data ?? [])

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
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Companies in each lifecycle stage</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Stage
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Companies
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.stage} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {stageLabel(row.stage)}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {row.company_count}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="text-text-primary">
          <th scope="row" className="pt-1 text-left font-medium">
            Total
          </th>
          <td className="pt-1 text-right font-medium tabular-nums">{stageBoardTotal(rows)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
