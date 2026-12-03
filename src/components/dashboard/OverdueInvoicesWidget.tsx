import { useOverdueInvoices } from '@/hooks/use-money-widgets'
import {
  formatDate,
  formatDays,
  formatWholeDollars,
  hasOverdueInvoices,
  sortOverdueInvoiceRows,
} from '@/lib/money-widgets'

// Overdue invoices: unpaid invoices past their due date, oldest due date first,
// with the client, the amount and how many days late. No rows means No data
// yet. The due date sits under the invoice number so a medium card stays
// readable.
export default function OverdueInvoicesWidget() {
  const { data, isLoading, error } = useOverdueInvoices()
  const rows = sortOverdueInvoiceRows(data ?? [])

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

  if (!hasOverdueInvoices(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Overdue invoices, oldest due date first</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Invoice
          </th>
          <th scope="col" className="py-1 font-medium">
            Client
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Total
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Days overdue
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.invoice_number} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              <span className="block text-text-primary">{row.invoice_number}</span>
              <span className="block text-xs text-text-tertiary">{formatDate(row.due_date)}</span>
            </th>
            <td className="py-1 text-text-secondary">{row.client_name ?? 'No client'}</td>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.total)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatDays(row.days_overdue)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
