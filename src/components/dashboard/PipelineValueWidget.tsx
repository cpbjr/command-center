import { usePipelineValue } from '@/hooks/use-pipeline-widgets'
import { formatWholeDollars } from '@/lib/money-widgets'
import {
  hasPipelineValue,
  pipelineCompaniesTotal,
  pipelineStageLabel,
  pipelineValueTotal,
  sortPipelineStages,
} from '@/lib/pipeline-widgets'

// Pipeline value: companies and estimated monthly value per open stage, with a
// total row. When no stage has an estimate the card says "No data yet" instead
// of printing a row of zeros.
export default function PipelineValueWidget() {
  const { data, isLoading, error } = usePipelineValue()
  const rows = sortPipelineStages(data ?? [])
  const totalCompanies = pipelineCompaniesTotal(rows)
  const totalValue = pipelineValueTotal(rows)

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

  if (!hasPipelineValue(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">
        Companies and estimated monthly value in each open stage
      </caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Stage
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Companies
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Estimated monthly value
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.stage} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {pipelineStageLabel(row.stage)}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">{row.companies}</td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {formatWholeDollars(row.est_monthly_value)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="text-text-primary">
          <th scope="row" className="pt-1 text-left font-medium">
            Total
          </th>
          <td className="pt-1 text-right font-medium tabular-nums">{totalCompanies}</td>
          <td className="pt-1 text-right font-medium tabular-nums">
            {formatWholeDollars(totalValue)}
          </td>
        </tr>
      </tfoot>
    </table>
  )
}
