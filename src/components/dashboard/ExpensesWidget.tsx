import { useExpenses } from '@/hooks/use-money-widgets'
import { formatMoney, formatMonth, hasExpenses, sortExpenseRows } from '@/lib/money-widgets'

// Expenses: one row per month and category, newest month first, categories in
// name order inside a month.
export default function ExpensesWidget() {
  const { data, isLoading, error } = useExpenses()
  const rows = sortExpenseRows(data ?? [])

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

  if (!hasExpenses(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Expenses by month and category</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Month
          </th>
          <th scope="col" className="py-1 font-medium">
            Category
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Amount
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={`${row.month}-${row.category}`}
            className="border-b border-border-subtle last:border-0"
          >
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {formatMonth(row.month)}
            </th>
            <td className="py-1 text-text-secondary">{row.category}</td>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatMoney(row.amount)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
