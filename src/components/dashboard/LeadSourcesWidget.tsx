import { useLeadSources } from '@/hooks/use-pipeline-widgets'
import { conversionShare, hasLeadSources, sortLeadSources } from '@/lib/pipeline-widgets'

// Lead sources: companies per source, how many became clients, and the client
// share as text. Text first, so the figures read without any chart.
export default function LeadSourcesWidget() {
  const { data, isLoading, error } = useLeadSources()
  const rows = sortLeadSources(data ?? [])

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

  if (!hasLeadSources(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Companies and clients by lead source</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Source
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Companies
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Clients
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Client share
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.source} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {row.source}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">{row.companies}</td>
            <td className="py-1 text-right tabular-nums text-text-secondary">{row.clients}</td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {conversionShare(row)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
